
(() => {
  'use strict';

  const client = window.sMartSupabase;
  const $ = (id) => document.getElementById(id);
  const money = (amount) => '৳' + Number(amount || 0).toLocaleString('en-BD');

  const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (ch) => ({
    '&':'&amp;',
    '<':'&lt;',
    '>':'&gt;',
    '"':'&quot;',
    "'":'&#39;'
  }[ch]));

  const defaults = {
    hero_title: 'Your next card starts here.',
    hero_subtitle: 'Pokémon cards, booster packs, and handmade accessories. Clear selling prices and simple order requests.',
    founder_name: 'Shuvro M Roy',
    whatsapp_number: '',
    store_notice: 'For the RCESC community. Please follow school rules and involve a parent or guardian before ordering.',
    schedule_text: 'Friday & Saturday: CLOSED',
    authenticity_text: 'Each listing should clearly state whether an item is genuine, unofficial, or handmade. Please check the product note before ordering.'
  };

  let productRows = [];
  let categoryRows = [];

  const projectUrl = String(window.S_MART_SUPABASE_URL || '').trim();

  try {
    $('project-label').textContent = new URL(projectUrl).host || 'Not configured';
  } catch {
    $('project-label').textContent = 'Not configured';
  }

  function setMessage(id, message, isError = false) {
    const node = $(id);
    if (!node) return;

    node.textContent = message || '';
    node.classList.toggle('danger-note', Boolean(isError));
  }

  function showLogin() {
    $('login-panel').hidden = false;
    $('dashboard').hidden = true;
    $('logout').hidden = true;
  }

  function showDashboard(user) {
    $('login-panel').hidden = true;
    $('dashboard').hidden = false;
    $('logout').hidden = false;
    $('admin-email').textContent = user?.email || 'Signed-in admin';
    $('uid-help').hidden = true;
  }

  // ADMIN VERIFICATION

  async function checkAdmin(user) {
    if (!client) {
      throw new Error(
        window.S_MART_CONFIG_ERROR || 'Supabase is not configured.'
      );
    }

    const { data, error } = await client.rpc('is_smart_admin');

    if (error) {
      const failure = new Error(error.message || 'Could not verify admin permissions.');
      failure.kind = 'rpc_error';
      failure.code = error.code || '';
      throw failure;
    }

    if (data !== true) {
      const failure = new Error(
        'This signed-in account is not on the admin allowlist.'
      );
      failure.kind = 'not_admin';
      failure.user = user;
      throw failure;
    }

    return true;
  }

  function showAllowlistHelp(user) {
    const uid = String(user?.id || '');

    const sql =
      `insert into public.admin_users (user_id)\n` +
      `values ('${uid}')\n` +
      `on conflict (user_id) do nothing;`;

    $('current-uid').textContent = uid || 'Could not read user ID';
    $('allowlist-sql').textContent = sql;
    $('uid-help').hidden = !uid;

    setMessage(
      'login-msg',
      'Sign-in succeeded, but this user is not on the admin allowlist.',
      true
    );
  }

  async function handleStartError(error, user) {
    showLogin();

    if (error?.kind === 'not_admin') {
      showAllowlistHelp(user || error.user);
      try {
        await client?.auth.signOut();
      } catch {}
      return;
    }

    setMessage(
      'login-msg',
      'Admin verification failed: ' + (error?.message || 'Unknown error'),
      true
    );
  }

  async function start(user) {
    await checkAdmin(user);
    showDashboard(user);

    await Promise.allSettled([
      loadProducts(),
      loadOrders(),
      loadSettings(),
      loadCategories()
    ]);
  }

  $('login-form').addEventListener('submit', async (event) => {
    event.preventDefault();

    if (!client) {
      setMessage('login-msg', 'Supabase is not connected.', true);
      return;
    }

    const form = event.currentTarget;
    const button = $('login-button');
    const data = new FormData(form);

    button.disabled = true;
    setMessage('login-msg', 'Signing in…');

    try {
      const { data: result, error } =
        await client.auth.signInWithPassword({
          email: String(data.get('email') || '').trim(),
          password: String(data.get('password') || '')
        });

      if (error) throw error;

      await start(result.user);

    } catch (error) {
      if (error?.kind === 'not_admin' || error?.kind === 'rpc_error') {
        await handleStartError(error, error.user);
      } else {
        setMessage('login-msg', error.message, true);
      }
    } finally {
      button.disabled = false;
    }
  });

  $('copy-uid').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText($('current-uid').textContent);
      setMessage('login-msg', 'UID copied.');
    } catch {
      setMessage('login-msg', 'Select and copy the UID.');
    }
  });

  $('copy-sql').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText($('allowlist-sql').textContent);
      setMessage('login-msg', 'SQL copied.');
    } catch {
      setMessage('login-msg', 'Select and copy the SQL.');
    }
  });

  $('logout').addEventListener('click', async () => {
    try {
      await client?.auth.signOut();
    } finally {
      location.reload();
    }
  });

  // TABS

  document.querySelectorAll('.tab').forEach((button) => {
    button.addEventListener('click', () => {
      document.querySelectorAll('.tab').forEach((item) =>
        item.classList.remove('active')
      );

      button.classList.add('active');

      document.querySelectorAll('.tab-content').forEach((item) => {
        item.hidden = true;
      });

      const target = $('tab-' + button.dataset.tab);
      if (target) target.hidden = false;

      if (button.dataset.tab === 'orders') loadOrders();

      if (button.dataset.tab === 'products') {
        Promise.allSettled([loadProducts(), loadCategories()]);
      }
    });
  });

  // CATEGORY MANAGEMENT

  const defaultCategories = [
    'Individual Cards',
    'Booster Packs',
    'Card Collection',
    'Handmade Products'
  ];

  function populateProductCategorySelect(currentValue = '') {
    const select = $('product-category');
    if (!select) return;

    const names = [...new Set(categoryRows.map((row) => row.name))];

    if (currentValue && !names.includes(currentValue)) {
      names.push(currentValue);
    }

    select.innerHTML = names.map((name) =>
      `<option value="${escapeHtml(name)}">${escapeHtml(name)}</option>`
    ).join('');

    if (currentValue && names.includes(currentValue)) {
      select.value = currentValue;
    }
  }

  function renderCategoryList() {
    const host = $('category-list');
    if (!host) return;

    if (!categoryRows.length) {
      host.innerHTML = '<p class="empty">No active categories yet.</p>';
      return;
    }

    host.innerHTML = `
      <div class="category-chip-list">
        ${categoryRows.map((category) => {
          const usage = productRows.filter(
            (product) => product.category === category.name
          ).length;

          return `
            <div class="category-chip">
              <span>
                ${escapeHtml(category.name)}
                <small>${usage} products</small>
              </span>

              <button
                type="button"
                class="delete"
                data-delete-category="${escapeHtml(category.name)}"
                ${usage ? 'disabled' : ''}
              >
                ${usage ? 'In use' : 'Delete'}
              </button>
            </div>
          `;
        }).join('')}
      </div>
    `;

    host.querySelectorAll('[data-delete-category]').forEach((button) => {
      button.addEventListener('click', () =>
        deleteCategory(button.dataset.deleteCategory)
      );
    });
  }

  async function loadCategories() {
    const { data, error } = await client
      .from('product_categories')
      .select('name,sort_order,is_active')
      .eq('is_active', true)
      .order('sort_order', { ascending: true })
      .order('name', { ascending: true });

    if (error) {
      setMessage('category-msg', error.message, true);
      categoryRows = defaultCategories.map((name, index) => ({
        name,
        sort_order: index,
        is_active: true
      }));
    } else {
      categoryRows = data || [];
      setMessage('category-msg', '');
    }

    populateProductCategorySelect(
      $('product-form')?.elements.category?.value || ''
    );

    renderCategoryList();
  }

  $('category-form').addEventListener('submit', async (event) => {
    event.preventDefault();

    const input = $('new-category-name');
    const name = String(input.value || '').trim().replace(/\s+/g, ' ');

    if (!name || name.length > 60) {
      setMessage('category-msg', 'Enter a category name.', true);
      input.focus();
      return;
    }

    if (categoryRows.some(
      (row) => row.name.toLowerCase() === name.toLowerCase()
    )) {
      setMessage('category-msg', 'That category already exists.', true);
      return;
    }

    const button = $('add-category-button');
    button.disabled = true;

    try {
      const nextSort = categoryRows.reduce(
        (max, row) => Math.max(max, Number(row.sort_order) || 0),
        0
      ) + 10;

      const { error } = await client
        .from('product_categories')
        .insert({ name, sort_order: nextSort, is_active: true });

      if (error) throw error;

      input.value = '';
      await loadCategories();
      populateProductCategorySelect(name);

      setMessage('category-msg', `Category "${name}" added.`);
    } catch (error) {
      setMessage('category-msg', error.message, true);
    } finally {
      button.disabled = false;
    }
  });

  async function deleteCategory(name) {
    if (productRows.some((product) => product.category === name)) {
      setMessage('category-msg', 'Move its products before deleting.', true);
      return;
    }

    if (!confirm(`Delete category "${name}"?`)) return;

    const { error } = await client
      .from('product_categories')
      .delete()
      .eq('name', name);

    if (error) {
      setMessage('category-msg', error.message, true);
      return;
    }

    await loadCategories();
  }

  // PRODUCT MANAGEMENT

  async function loadProducts() {
    const { data, error } = await client
      .from('products')
      .select('*')
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: true });

    if (error) {
      setMessage('product-list-msg', error.message, true);
      return;
    }

    productRows = data || [];
    renderCategoryList();

    $('stat-products').textContent =
      productRows.filter((p) => p.is_active).length;

    if (!productRows.length) {
      $('product-list').innerHTML =
        '<p class="empty">No products yet.</p>';
      return;
    }

    $('product-list').innerHTML = `
      <table>
        <thead>
          <tr>
            <th>Image</th>
            <th>Product</th>
            <th>Price</th>
            <th>Stock</th>
            <th>Visibility</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          ${productRows.map((p) => `
            <tr>
              <td>
                <img src="${escapeHtml(p.image_url || 'assets/image-placeholder.svg')}"
                     alt=""
                     onerror="this.onerror=null;this.src='assets/image-placeholder.svg'">
              </td>
              <td>
                <b>${escapeHtml(p.name)}</b>
                <br><small>${escapeHtml(p.category)}</small>
              </td>
              <td>${money(p.price)}</td>
              <td>
                <span class="stock-badge ${p.stock_status === 'Out of Stock' ? 'stock-out' : 'stock-in'}">
                  ${p.stock_status === 'Out of Stock' ? 'Out of Stock' : 'In Stock'}
                </span>
              </td>
              <td>${p.is_active ? 'Visible' : 'Hidden'}</td>
              <td>
                <div class="row-actions">
                  <button type="button" data-edit="${escapeHtml(p.id)}">Edit</button>
                  <button type="button" data-stock-toggle="${escapeHtml(p.id)}">
                    ${p.stock_status === 'Out of Stock' ? 'Restock' : 'Out of Stock'}
                  </button>
                  <button type="button" data-toggle="${escapeHtml(p.id)}">
                    ${p.is_active ? 'Hide' : 'Show'}
                  </button>
                  <button type="button" class="delete" data-delete="${escapeHtml(p.id)}">
                    Delete
                  </button>
                </div>
              </td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    `;

    $('product-list').querySelectorAll('[data-edit]').forEach((button) =>
      button.addEventListener('click', () => editProduct(button.dataset.edit))
    );

    $('product-list').querySelectorAll('[data-stock-toggle]').forEach((button) =>
      button.addEventListener('click', () => toggleStock(button.dataset.stockToggle))
    );

    $('product-list').querySelectorAll('[data-toggle]').forEach((button) =>
      button.addEventListener('click', () => toggleProduct(button.dataset.toggle))
    );

    $('product-list').querySelectorAll('[data-delete]').forEach((button) =>
      button.addEventListener('click', () => deleteProduct(button.dataset.delete))
    );
  }

  function editProduct(id = '') {
    const product = id
      ? productRows.find((row) => String(row.id) === String(id))
      : null;

    const form = $('product-form');
    form.reset();
    form.hidden = false;

    form.elements.id.value = product?.id || '';
    form.elements.slug.value = product?.slug || '';
    form.elements.name.value = product?.name || '';

    populateProductCategorySelect(
      product?.category || 'Individual Cards'
    );

    form.elements.category.value =
      product?.category || categoryRows[0]?.name || 'Individual Cards';

    form.elements.stock_status.value =
      product?.stock_status || 'In Stock';

    form.elements.price.value = product?.price ?? '';
    form.elements.unit.value = product?.unit || '';
    form.elements.sort_order.value = product?.sort_order ?? 0;
    form.elements.image_url.value = product?.image_url || '';
    form.elements.description.value = product?.description || '';
    form.elements.auth.value = product?.auth || '';
    form.elements.is_active.checked = product?.is_active ?? true;
    form.elements.image_file.value = '';

    $('product-form-title').textContent =
      product ? 'Edit product' : 'Add product';

    setMessage('product-msg', '');
    form.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function slugify(text) {
    const base = String(text || 'product')
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 55) || 'product';

    return `${base}-${Math.random().toString(36).slice(2, 7)}`;
  }

  $('new-product').addEventListener('click', () => editProduct(''));

  $('cancel-product').addEventListener('click', () => {
    $('product-form').hidden = true;
  });

  $('product-form').addEventListener('submit', async (event) => {
    event.preventDefault();

    const form = event.currentTarget;
    const data = new FormData(form);
    const id = String(data.get('id') || '');
    const button = $('save-product');

    button.disabled = true;
    setMessage('product-msg', 'Saving…');

    try {
      let imageUrl = String(data.get('image_url') || '').trim();
      const file = form.elements.image_file.files?.[0];

      if (file) {
        if (!file.type.startsWith('image/')) {
          throw new Error('Please choose an image file.');
        }

        if (file.size > 5 * 1024 * 1024) {
          throw new Error('Image must be 5 MB or smaller.');
        }

        const extension =
          (file.name.split('.').pop() || 'jpg')
            .toLowerCase()
            .replace(/[^a-z0-9]/g, '') || 'jpg';

        const path =
          `products/${Date.now()}-${Math.random().toString(36).slice(2, 9)}.${extension}`;

        const { error: uploadError } = await client.storage
          .from('product-images')
          .upload(path, file, { upsert: false, contentType: file.type });

        if (uploadError) throw uploadError;

        imageUrl = client.storage
          .from('product-images')
          .getPublicUrl(path).data.publicUrl;
      }

      const name = String(data.get('name') || '').trim();

      const row = {
        slug: String(data.get('slug') || '').trim() || slugify(name),
        name,
        category: String(data.get('category') || 'Individual Cards'),
        stock_status: String(data.get('stock_status') || 'In Stock'),
        price: Number(data.get('price')),
        unit: String(data.get('unit') || '').trim(),
        sort_order: Number(data.get('sort_order') || 0),
        image_url: imageUrl || 'assets/image-placeholder.svg',
        description: String(data.get('description') || '').trim(),
        auth: String(data.get('auth') || '').trim(),
        is_active: form.elements.is_active.checked,
        updated_at: new Date().toISOString()
      };

      if (!name || !Number.isInteger(row.price) || row.price < 0) {
        throw new Error('Enter a product name and a valid whole-number price.');
      }

      if (!row.category) throw new Error('Choose a product category.');

      if (!['In Stock', 'Out of Stock'].includes(row.stock_status)) {
        throw new Error('Choose a valid stock status.');
      }

      const result = id
        ? await client.from('products').update(row).eq('id', id)
        : await client.from('products').insert(row);

      if (result.error) throw result.error;

      setMessage('product-msg', 'Product saved.');
      form.hidden = true;
      await loadProducts();

    } catch (error) {
      setMessage('product-msg', error.message || 'Could not save product.', true);
    } finally {
      button.disabled = false;
    }
  });

  async function toggleStock(id) {
    const product = productRows.find((row) => String(row.id) === String(id));
    if (!product) return;

    const nextStatus =
      product.stock_status === 'Out of Stock' ? 'In Stock' : 'Out of Stock';

    if (!confirm(`Change "${product.name}" to ${nextStatus}?`)) return;

    const { error } = await client.from('products')
      .update({
        stock_status: nextStatus,
        updated_at: new Date().toISOString()
      })
      .eq('id', id);

    if (error) setMessage('product-list-msg', error.message, true);
    else await loadProducts();
  }

  async function toggleProduct(id) {
    const product = productRows.find((row) => String(row.id) === String(id));
    if (!product) return;

    const { error } = await client.from('products')
      .update({
        is_active: !product.is_active,
        updated_at: new Date().toISOString()
      })
      .eq('id', id);

    if (error) setMessage('product-list-msg', error.message, true);
    else await loadProducts();
  }

  async function deleteProduct(id) {
    const product = productRows.find((row) => String(row.id) === String(id));

    if (!product || !confirm(`Delete "${product.name}"? Existing orders will remain.`)) {
      return;
    }

    const { error } = await client.from('products').delete().eq('id', id);

    if (error) setMessage('product-list-msg', error.message, true);
    else await loadProducts();
  }

  // WHATSAPP NUMBER FORMATTING

  function getWhatsAppNumber(rawNumber) {
    let digits = String(rawNumber || '').replace(/\D/g, '');

    // Bangladesh local mobile number: 01XXXXXXXXX -> 8801XXXXXXXXX
    if (digits.startsWith('01') && digits.length === 11) {
      digits = '88' + digits;
    } else if (digits.startsWith('0') && digits.length >= 10) {
      digits = '88' + digits.slice(1);
    }

    return digits.length >= 10 && digits.length <= 15 ? digits : '';
  }

  // ORDERS

  async function loadOrders() {
    const { data, error } = await client.from('orders')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(200);

    if (error) {
      setMessage('orders-msg', error.message, true);
      return;
    }

    const rows = data || [];

    $('stat-orders').textContent = rows.length;
    $('stat-pending').textContent =
      rows.filter((row) => row.status === 'Pending').length;

    setMessage('orders-msg', '');

    if (!rows.length) {
      $('orders-list').innerHTML =
        '<p class="empty">No order requests received yet.</p>';
      return;
    }

    const statuses = ['Pending', 'Confirmed', 'Completed', 'Cancelled'];

    $('orders-list').innerHTML = `
      <table>
        <thead>
          <tr>
            <th>Request</th>
            <th>Customer details</th>
            <th>Items</th>
            <th>Total</th>
            <th>Status</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          ${rows.map((order) => {
            const items = Array.isArray(order.items) ? order.items : [];

            const itemText = items.map((item) =>
              `${escapeHtml(item.name || 'Product')} × ${Number(item.quantity) || 1}`
            ).join('<br>');

            const date = order.created_at
              ? new Date(order.created_at).toLocaleString()
              : '';

            const phone = getWhatsAppNumber(order.contact);

            const callAction = phone
              ? `<a
                   href="https://wa.me/${phone}"
                   target="_blank"
                   rel="noopener noreferrer"
                   aria-label="Open WhatsApp chat with ${escapeHtml(order.customer_name || 'customer')}"
                   title="Open WhatsApp chat, then start a voice call inside WhatsApp"
                   style="display:inline-flex;align-items:center;justify-content:center;background:#16a34a;color:#fff;text-decoration:none;padding:8px 12px;border-radius:7px;font-weight:700;white-space:nowrap;"
                 >☎ Call</a>`
              : `<button type="button" disabled title="No valid WhatsApp number was supplied"
                   style="background:#9ca3af;color:white;border:0;padding:8px 12px;border-radius:7px;">
                   ☎ Call
                 </button>`;

            const legacyStatus = !statuses.includes(order.status)
              ? `<option value="${escapeHtml(order.status)}" selected disabled>${escapeHtml(order.status)} (current)</option>`
              : '';

            return `
              <tr>
                <td>
                  <b>#${escapeHtml(String(order.id).slice(0, 8).toUpperCase())}</b>
                  <br><small>${escapeHtml(date)}</small>
                </td>

                <td>
                  <b>${escapeHtml(order.customer_name || '')}</b>
                  <br><small>${escapeHtml(order.class_name || '')}</small>
                  <br><small>WhatsApp: ${escapeHtml(order.contact || '—')}</small>
                  <br><small>Email: ${escapeHtml(order.email || '—')}</small>
                </td>

                <td class="order-items">${itemText || '—'}</td>
                <td>${money(order.total_amount)}</td>

                <td>
                  <select data-order-status="${escapeHtml(order.id)}"
                          aria-label="Update order status">
                    ${legacyStatus}
                    ${statuses.map((status) => `
                      <option value="${status}"
                        ${order.status === status ? 'selected' : ''}>
                        ${status}
                      </option>
                    `).join('')}
                  </select>
                </td>

                <td>
                  <div style="display:flex;flex-wrap:wrap;gap:7px;align-items:center;">
                    ${callAction}

                    <button
                      type="button"
                      class="delete"
                      data-delete-order="${escapeHtml(order.id)}"
                      style="background:#dc2626;color:white;border:0;padding:8px 12px;border-radius:7px;font-weight:700;cursor:pointer;white-space:nowrap;"
                    >Delete</button>
                  </div>
                </td>
              </tr>
            `;
          }).join('')}
        </tbody>
      </table>
    `;

    // Update order status

    $('orders-list').querySelectorAll('[data-order-status]').forEach((select) => {
      select.addEventListener('change', async () => {
        const orderId = select.dataset.orderStatus;
        select.disabled = true;

        try {
          const { error: updateError } = await client.from('orders')
            .update({ status: select.value })
            .eq('id', orderId);

          if (updateError) throw updateError;

          await loadOrders();
          setMessage('orders-msg', 'Order status updated.');

        } catch (error) {
          await loadOrders();
          setMessage('orders-msg', error.message || 'Could not update order status.', true);
        }
      });
    });

    // Delete a single order

    $('orders-list').querySelectorAll('[data-delete-order]').forEach((button) => {
      button.addEventListener('click', async () => {
        const orderId = button.dataset.deleteOrder;
        const label = '#' + String(orderId).slice(0, 8).toUpperCase();

        if (!confirm(`Permanently delete order ${label}? This cannot be undone.`)) {
          return;
        }

        button.disabled = true;
        button.textContent = 'Deleting…';

        try {
          const { data: deletedRows, error: deleteError } = await client
            .from('orders')
            .delete()
            .eq('id', orderId)
            .select('id');

          if (deleteError) throw deleteError;

          if (!deletedRows || deletedRows.length === 0) {
            throw new Error('No order was deleted. Check the admin DELETE permission in Supabase.');
          }

          await loadOrders();
          setMessage('orders-msg', `Order ${label} deleted successfully.`);

        } catch (error) {
          await loadOrders();
          setMessage('orders-msg', error.message || 'Could not delete this order.', true);
        }
      });
    });
  }

  // TOP BUTTON: CLEAR ALL ORDERS
  // This is destructive and requires explicit confirmation.

  const clearOrdersButton = $('refresh-orders');

  clearOrdersButton.textContent = 'Clear All Orders';
  clearOrdersButton.setAttribute('aria-label', 'Permanently delete all orders');
  clearOrdersButton.title = 'Permanently delete every order request';

  clearOrdersButton.addEventListener('click', async () => {
    const confirmed = window.confirm(
      'Permanently delete ALL order requests?\n\n' +
      'Pending, Confirmed, Completed, and Cancelled orders will all be deleted.\n\n' +
      'This action cannot be undone.'
    );

    if (!confirmed) return;

    clearOrdersButton.disabled = true;
    clearOrdersButton.textContent = 'Deleting…';
    setMessage('orders-msg', 'Deleting all order requests…');

    try {
      const { count, error } = await client
        .from('orders')
        .delete({ count: 'exact' })
        .not('id', 'is', null);

      if (error) throw error;

      await loadOrders();

      if (typeof count === 'number') {
        setMessage(
          'orders-msg',
          `${count} orders permanently deleted.`
        );
      } else {
        setMessage('orders-msg', 'All matching order requests were deleted.');
      }

    } catch (error) {
      setMessage(
        'orders-msg',
        error.message || 'Could not delete orders. Check admin DELETE permission.',
        true
      );
    } finally {
      clearOrdersButton.disabled = false;
      clearOrdersButton.textContent = 'Clear All Orders';
    }
  });

  // WEBSITE CONTENT

  async function loadSettings() {
    const form = $('settings-form');

    const { data, error } = await client
      .from('site_settings')
      .select('key,value');

    if (error) {
      setMessage('settings-msg', error.message, true);
      return;
    }

    const values = { ...defaults };

    (data || []).forEach((row) => {
      values[row.key] = row.value;
    });

    Object.keys(defaults).forEach((key) => {
      if (form.elements[key]) {
        form.elements[key].value = values[key] ?? '';
      }
    });
  }

  $('settings-form').addEventListener('submit', async (event) => {
    event.preventDefault();

    const form = event.currentTarget;
    const whatsappNumber =
      String(form.elements.whatsapp_number.value || '').trim();

    const digits = whatsappNumber.replace(/\D/g, '');

    if (
      !/^\+?[0-9][0-9\s()\-]*$/.test(whatsappNumber) ||
      digits.length < 7 ||
      digits.length > 15
    ) {
      setMessage(
        'settings-msg',
        'A valid WhatsApp number is required. Enter 7–15 digits.',
        true
      );
      form.elements.whatsapp_number.focus();
      return;
    }

    const button = form.querySelector('button[type="submit"]');
    button.disabled = true;
    setMessage('settings-msg', 'Saving…');

    try {
      for (const key of Object.keys(defaults)) {
        const value = key === 'whatsapp_number'
          ? whatsappNumber
          : String(form.elements[key].value || '');

        const { error } = await client
          .from('site_settings')
          .upsert({ key, value }, { onConflict: 'key' });

        if (error) throw error;
      }

      setMessage('settings-msg', 'Saved successfully.');

    } catch (error) {
      setMessage('settings-msg', error.message || 'Could not save website content.', true);
    } finally {
      button.disabled = false;
    }
  });

  // STARTUP

  async function init() {
    if (!client) {
      showLogin();
      setMessage(
        'login-msg',
        window.S_MART_CONFIG_ERROR || 'Supabase is not connected.',
        true
      );
      return;
    }

    setMessage('login-msg', '');

    const { data, error } = await client.auth.getSession();

    if (error) {
      setMessage('login-msg', error.message, true);
      return;
    }

    if (data?.session?.user) {
      try {
        await start(data.session.user);
      } catch (problem) {
        await handleStartError(
          problem,
          problem?.user || data.session.user
        );
      }
    }
  }

  init().catch((error) => {
    showLogin();
    setMessage(
      'login-msg',
      'Startup error: ' + (error.message || 'Unknown error'),
      true
    );
  });

})();
