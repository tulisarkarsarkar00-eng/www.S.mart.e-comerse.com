(() => {
  'use strict';
  const client = window.sMartSupabase;
  const $ = (id) => document.getElementById(id);
  const money = (amount) => '৳' + Number(amount || 0).toLocaleString('en-BD');
  const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (ch) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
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
  try { $('project-label').textContent = new URL(projectUrl).host || 'Not configured'; }
  catch { $('project-label').textContent = 'Not configured'; }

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

  async function checkAdmin(user) {
    if (!client) throw new Error(window.S_MART_CONFIG_ERROR || 'Supabase is not configured.');
    // This RPC matches the SQL file in this ZIP. Do not query admin_users from browser code.
    const {data, error} = await client.rpc('is_smart_admin');
    if (error) {
      const failure = new Error(error.message || 'Could not verify admin permissions.');
      failure.kind = 'rpc_error';
      failure.code = error.code || '';
      throw failure;
    }
    if (data !== true) {
      const failure = new Error('This signed-in account is not on the admin allowlist for the connected Supabase project.');
      failure.kind = 'not_admin';
      failure.user = user;
      throw failure;
    }
    return true;
  }

  function showAllowlistHelp(user) {
    const uid = String(user?.id || '');
    const sql = `insert into public.admin_users (user_id)\nvalues ('${uid}')\non conflict (user_id) do nothing;`;
    $('current-uid').textContent = uid || 'Could not read user ID';
    $('allowlist-sql').textContent = sql;
    $('uid-help').hidden = !uid;
    setMessage('login-msg', 'Sign-in succeeded, but this user is not allowlisted in the Supabase project shown below.', true);
  }

  async function handleStartError(error, user) {
    showLogin();
    if (error?.kind === 'not_admin') {
      showAllowlistHelp(user || error.user);
      // Sign out after capturing the current UID, so the user can retry after the SQL is run.
      try { await client?.auth.signOut(); } catch { /* keep the visible troubleshooting message */ }
      return;
    }
    if (error?.kind === 'rpc_error' && (error.code === 'PGRST202' || /is_smart_admin|schema cache|function/i.test(error.message))) {
      setMessage('login-msg', 'The admin-check function is missing or not refreshed. Run the full supabase-schema.sql file from this ZIP in this same Supabase project, then reload. Details: ' + error.message, true);
      return;
    }
    setMessage('login-msg', 'Admin verification failed: ' + (error?.message || 'Unknown error'), true);
  }

  async function start(user) {
    await checkAdmin(user);
    showDashboard(user);
    await Promise.allSettled([loadProducts(), loadOrders(), loadSettings(), loadCategories(), loadCustomers()]);
    await loadBanners();
    await loadStoreManagement();
  }

  $('login-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!client) {
      setMessage('login-msg', window.S_MART_CONFIG_ERROR || 'Supabase is not connected. Check supabase-config.js.', true);
      return;
    }
    const form = event.currentTarget;
    const button = $('login-button');
    const data = new FormData(form);
    button.disabled = true;
    setMessage('login-msg', 'Signing in…');
    $('uid-help').hidden = true;
    try {
      const {data: result, error} = await client.auth.signInWithPassword({
        email: String(data.get('email') || '').trim(),
        password: String(data.get('password') || '')
      });
      if (error) throw error;
      await start(result.user);
    } catch (error) {
      const user = error?.user || null;
      if (error?.kind === 'not_admin') {
        await handleStartError(error, user);
      } else if (error?.kind === 'rpc_error') {
        await handleStartError(error, user);
      } else {
        setMessage('login-msg', error.message || 'Sign-in failed. Check the email and password.', true);
      }
    } finally {
      button.disabled = false;
    }
  });

  $('copy-uid').addEventListener('click', async () => {
    const value = $('current-uid').textContent;
    try { await navigator.clipboard.writeText(value); setMessage('login-msg', 'UID copied. Paste the SQL shown below into the same Supabase project.'); }
    catch { setMessage('login-msg', 'Select and copy the UID shown above.'); }
  });
  $('copy-sql').addEventListener('click', async () => {
    const value = $('allowlist-sql').textContent;
    try { await navigator.clipboard.writeText(value); setMessage('login-msg', 'SQL copied. Run it in the SQL Editor of the connected project.'); }
    catch { setMessage('login-msg', 'Select and copy the SQL shown above.'); }
  });

  $('logout').addEventListener('click', async () => {
    try { await client?.auth.signOut(); } finally { location.reload(); }
  });

  document.querySelectorAll('.tab').forEach((button) => {
    button.addEventListener('click', () => {
      document.querySelectorAll('.tab').forEach((item) => item.classList.remove('active'));
      button.classList.add('active');
      document.querySelectorAll('.tab-content').forEach((item) => { item.hidden = true; });
      const target = $('tab-' + button.dataset.tab);
      if (target) target.hidden = false;
      if (button.dataset.tab === 'orders') loadOrders();
      if (button.dataset.tab === 'customers') loadCustomers();
      if (button.dataset.tab === 'products') Promise.allSettled([loadProducts(), loadCategories()]);
      if (button.dataset.tab === 'promotions') loadProducts().then(loadBanners);
      if (['notices','faqs','store-status','featured'].includes(button.dataset.tab)) loadStoreManagement();
      if (button.dataset.tab === 'featured') loadProducts().then(populateFeaturedSelect);
    });
  });

  const defaultCategories = [
    'Individual Cards', 'Booster Packs', 'Card Collection', 'Handmade Products'
  ];

  function populateProductCategorySelect(currentValue = '') {
    const select = $('product-category');
    if (!select) return;
    const names = [...new Set(categoryRows.map((row) => row.name))];
    if (currentValue && !names.includes(currentValue)) names.push(currentValue);
    select.innerHTML = names.map((name) =>
      `<option value="${escapeHtml(name)}">${escapeHtml(name)}</option>`
    ).join('');
    if (currentValue && names.includes(currentValue)) select.value = currentValue;
    else if (!select.value && names.length) select.value = names[0];
  }

  function renderCategoryList() {
    const host = $('category-list');
    if (!host) return;
    if (!categoryRows.length) {
      host.innerHTML = '<p class="empty">No active categories yet. Add your first category above.</p>';
      return;
    }
    host.innerHTML = `<div class="category-chip-list">${categoryRows.map((category) => {
      const usage = productRows.filter((product) => product.category === category.name).length;
      return `<div class="category-chip"><span>${escapeHtml(category.name)} <small>${usage} product${usage === 1 ? '' : 's'}</small></span><button type="button" class="delete" data-delete-category="${escapeHtml(category.name)}" ${usage ? 'disabled title="Move products to another category before deleting."' : ''}>${usage ? 'In use' : 'Delete'}</button></div>`;
    }).join('')}</div>`;
    host.querySelectorAll('[data-delete-category]').forEach((button) => {
      button.addEventListener('click', () => deleteCategory(button.dataset.deleteCategory));
    });
  }

  async function loadCategories() {
    const {data, error} = await client.from('product_categories')
      .select('name,sort_order,is_active')
      .eq('is_active', true)
      .order('sort_order', {ascending:true})
      .order('name', {ascending:true});
    if (error) {
      setMessage('category-msg', 'Could not load categories. Run the stock/categories SQL migration. ' + error.message, true);
      categoryRows = defaultCategories.map((name, index) => ({name, sort_order:index, is_active:true}));
    } else {
      categoryRows = data || [];
      setMessage('category-msg', '');
    }
    populateProductCategorySelect($('product-form')?.elements.category?.value || '');
    renderCategoryList();
  }

  $('category-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const input = $('new-category-name');
    const name = String(input.value || '').trim().replace(/\s+/g, ' ');
    if (!name || name.length > 60) {
      setMessage('category-msg', 'Enter a category name (1–60 characters).', true);
      input.focus();
      return;
    }
    if (categoryRows.some((row) => row.name.toLowerCase() === name.toLowerCase())) {
      setMessage('category-msg', 'That category already exists.', true);
      input.focus();
      return;
    }
    const button = $('add-category-button');
    button.disabled = true;
    setMessage('category-msg', 'Adding category…');
    try {
      const nextSort = categoryRows.reduce((max, row) => Math.max(max, Number(row.sort_order) || 0), 0) + 10;
      const {error} = await client.from('product_categories').insert({name, sort_order:nextSort, is_active:true});
      if (error) throw error;
      input.value = '';
      await loadCategories();
      populateProductCategorySelect(name);
      setMessage('category-msg', `Category “${name}” added. It is now available in the storefront filter and product editor.`);
    } catch (error) {
      setMessage('category-msg', error.message || 'Could not add category.', true);
    } finally {
      button.disabled = false;
    }
  });

  async function deleteCategory(name) {
    const inUse = productRows.some((product) => product.category === name);
    if (inUse) {
      setMessage('category-msg', 'This category is used by products. Move those products to another category first.', true);
      return;
    }
    if (!confirm(`Delete category “${name}”?`)) return;
    const {error} = await client.from('product_categories').delete().eq('name', name);
    if (error) {
      setMessage('category-msg', error.message || 'Could not delete category.', true);
      return;
    }
    await loadCategories();
    setMessage('category-msg', `Category “${name}” deleted.`);
  }

  function updateInventoryOverview(){
    const active=productRows.filter(p=>p.is_active);
    const out=active.filter(p=>String(p.stock_status||'').toLowerCase()==='out of stock').length;
    const low=active.filter(p=>String(p.stock_status||'').toLowerCase()==='low stock').length;
    const inStock=active.length-out-low;
    const total=active.length;
    const set=(id,v)=>{const el=$(id);if(el)el.textContent=String(v)};
    set('inventory-in',inStock);set('inventory-low',low);set('inventory-out',out);
    const rings=[['in',inStock,'#19c58d'],['low',low,'#e6b54a'],['out',out,'#ed6876']];
    rings.forEach(([key,count,color])=>{
      const ring=$(`inventory-ring-${key}`);
      if(!ring)return;
      const pct=total?Math.max(0,Math.min(100,(count/total)*100)):0;
      const circle=ring.querySelector('.inventory-ring-progress');
      const label=ring.querySelector('.inventory-ring-percent');
      const circumference=2*Math.PI*16;
      if(circle){circle.style.strokeDasharray=String(circumference);circle.style.strokeDashoffset=String(circumference*(1-pct/100));circle.style.stroke=color;}
      if(label)label.textContent=`${Math.round(pct)}%`;
      ring.setAttribute('aria-label',`${count} of ${total} active products, ${Math.round(pct)} percent`);
    });
  }
  function updateOverviewOrders(rows){
    const host=$('overview-recent-orders');if(!host)return;
    const recent=rows.slice(0,5);
    host.innerHTML=recent.length?`<div class="recent-table"><div class="recent-row recent-head"><span>Order / Customer</span><span>Date</span><span>Total</span><span>Status</span></div>${recent.map(o=>`<div class="recent-row"><span><b>#${escapeHtml(String(o.id).slice(0,8).toUpperCase())}</b><small>${escapeHtml(o.customer_name||o.email||'Customer')}</small></span><span>${o.created_at?new Date(o.created_at).toLocaleDateString():'—'}</span><b>${money(o.total_amount)}</b><em class="status-pill ${String(o.status||'pending').toLowerCase()}">${escapeHtml(o.status||'Pending')}</em></div>`).join('')}</div>`:'<p class="empty">No order requests received yet.</p>';
    const now=new Date();const start=new Date(now);start.setDate(now.getDate()-6);start.setHours(0,0,0,0);
    const week=rows.filter(o=>o.created_at&&new Date(o.created_at)>=start).reduce((sum,o)=>sum+(Number(o.total_amount)||0),0);
    const total=$('week-sales');if(total)total.textContent=money(week);
    const chart=$('week-sales-chart');if(chart){const days=Array.from({length:7},(_,i)=>{const d=new Date(start);d.setDate(start.getDate()+i);return d});const vals=days.map(d=>rows.filter(o=>o.created_at&&new Date(o.created_at).toDateString()===d.toDateString()).reduce((sum,o)=>sum+(Number(o.total_amount)||0),0));const max=Math.max(1,...vals);const pts=vals.map((v,i)=>`${12+i*43},${76-(v/max)*58}`).join(' ');chart.innerHTML=`<svg viewBox="0 0 282 92" role="img" aria-label="Daily order request totals"><defs><linearGradient id="salesFill" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#16b894" stop-opacity=".32"/><stop offset="1" stop-color="#16b894" stop-opacity="0"/></linearGradient></defs><polygon points="${pts} 270,82 12,82" fill="url(#salesFill)"/><polyline points="${pts}" fill="none" stroke="#16b894" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>${vals.map((v,i)=>`<text x="${12+i*43}" y="91" text-anchor="middle">${days[i].toLocaleDateString(undefined,{weekday:'short'}).slice(0,2)}</text>`).join('')}</svg>`;}
  }

  async function loadProducts() {
    const {data, error} = await client.from('products').select('*').order('sort_order', {ascending:true}).order('created_at', {ascending:true});
    if (error) { setMessage('product-list-msg', error.message, true); return; }
    productRows = data || [];
    renderCategoryList();
    $('stat-products').textContent = productRows.filter((p) => p.is_active).length;
    updateInventoryOverview();
    setMessage('product-list-msg', '');
    if (!productRows.length) {
      $('product-list').innerHTML = '<p class="empty">No products yet. Add a product or run supabase-seed-products.sql.</p>';
      return;
    }
    $('product-list').innerHTML = `<table><thead><tr><th>Image</th><th>Product</th><th>Price</th><th>Stock</th><th>Visibility</th><th>Actions</th></tr></thead><tbody>${productRows.map((p) => `
      <tr>
        <td><img src="${escapeHtml(p.image_url || 'assets/image-placeholder.svg')}" alt="" onerror="this.onerror=null;this.src='assets/image-placeholder.svg'"></td>
        <td><b>${escapeHtml(p.name)}</b><br><small>${escapeHtml(p.category)}</small></td>
        <td>${money(p.price)}</td>
        <td><span class="stock-badge ${p.stock_status === 'Out of Stock' ? 'stock-out' : p.stock_status === 'Low Stock' ? 'stock-low' : 'stock-in'}">${escapeHtml(p.stock_status || 'In Stock')}</span></td>
        <td><span class="status">${p.is_active ? 'Visible' : 'Hidden'}</span></td>
        <td><div class="row-actions"><button type="button" class="edit" data-edit="${escapeHtml(p.id)}">Edit</button><button type="button" class="stock-toggle" data-stock-toggle="${escapeHtml(p.id)}">${p.stock_status === 'Out of Stock' ? 'Mark in stock' : 'Mark out of stock'}</button><button type="button" class="low-toggle" data-low-toggle="${escapeHtml(p.id)}">${p.stock_status === 'Low Stock' ? 'Mark in stock' : 'Mark low stock'}</button><button type="button" class="toggle" data-toggle="${escapeHtml(p.id)}">${p.is_active ? 'Hide' : 'Show'}</button><button type="button" class="delete" data-delete="${escapeHtml(p.id)}">Delete</button></div></td>
      </tr>`).join('')}</tbody></table>`;
    $('product-list').querySelectorAll('[data-edit]').forEach((button) => button.addEventListener('click', () => editProduct(button.dataset.edit)));
    $('product-list').querySelectorAll('[data-stock-toggle]').forEach((button) => button.addEventListener('click', () => toggleStock(button.dataset.stockToggle)));
    $('product-list').querySelectorAll('[data-low-toggle]').forEach((button) => button.addEventListener('click', () => setLowStock(button.dataset.lowToggle)));
    $('product-list').querySelectorAll('[data-toggle]').forEach((button) => button.addEventListener('click', () => toggleProduct(button.dataset.toggle)));
    $('product-list').querySelectorAll('[data-delete]').forEach((button) => button.addEventListener('click', () => deleteProduct(button.dataset.delete)));
  }

  function editProduct(id = '') {
    const product = id ? productRows.find((row) => String(row.id) === String(id)) : null;
    const form = $('product-form');
    form.reset();
    form.hidden = false;
    form.elements.id.value = product?.id || '';
    form.elements.slug.value = product?.slug || '';
    form.elements.name.value = product?.name || '';
    populateProductCategorySelect(product?.category || 'Individual Cards');
    form.elements.category.value = product?.category || categoryRows[0]?.name || 'Individual Cards';
    form.elements.stock_status.value = product?.stock_status || 'In Stock';
    form.elements.price.value = product?.price ?? '';
    form.elements.unit.value = product?.unit || '';
    form.elements.sort_order.value = product?.sort_order ?? 0;
    form.elements.image_url.value = product?.image_url || '';
    form.elements.gallery_urls.value = Array.isArray(product?.gallery_urls) ? product.gallery_urls.join('\n') : '';
    form.elements.description.value = product?.description || '';
    form.elements.auth.value = product?.auth || '';
    form.elements.is_active.checked = product?.is_active ?? true;
    form.elements.image_file.value = '';
    $('product-form-title').textContent = product ? 'Edit product' : 'Add product';
    setMessage('product-msg', '');
    form.scrollIntoView({behavior:'smooth', block:'start'});
  }

  function slugify(text) {
    const base = String(text || 'product').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0,55) || 'product';
    return `${base}-${Math.random().toString(36).slice(2,7)}`;
  }

  $('new-product').addEventListener('click', () => editProduct(''));
  $('cancel-product').addEventListener('click', () => { $('product-form').hidden = true; });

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
        if (!file.type.startsWith('image/')) throw new Error('Please choose an image file.');
        if (file.size > 5 * 1024 * 1024) throw new Error('Image must be 5 MB or smaller.');
        const extension = (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg';
        const path = `products/${Date.now()}-${Math.random().toString(36).slice(2,9)}.${extension}`;
        const {error: uploadError} = await client.storage.from('product-images').upload(path, file, {upsert:false, contentType:file.type});
        if (uploadError) throw uploadError;
        imageUrl = client.storage.from('product-images').getPublicUrl(path).data.publicUrl;
      }
      const galleryUrls = String(data.get('gallery_urls') || '').split(/[\n,]+/).map((url) => url.trim()).filter((url) => /^https:\/\//i.test(url));
      const galleryFiles = Array.from(form.elements.gallery_files?.files || []);
      if (galleryFiles.length > 5) throw new Error('Choose no more than 5 extra product images.');
      for (const galleryFile of galleryFiles) {
        if (!galleryFile.type.startsWith('image/')) throw new Error('Please choose valid image files for the gallery.');
        if (galleryFile.size > 5 * 1024 * 1024) throw new Error('Each gallery image must be 5 MB or smaller.');
        const extension = (galleryFile.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg';
        const galleryPath = `products/gallery-${Date.now()}-${Math.random().toString(36).slice(2,9)}.${extension}`;
        const {error: galleryUploadError} = await client.storage.from('product-images').upload(galleryPath, galleryFile, {upsert:false, contentType:galleryFile.type});
        if (galleryUploadError) throw galleryUploadError;
        galleryUrls.push(client.storage.from('product-images').getPublicUrl(galleryPath).data.publicUrl);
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
        gallery_urls: galleryUrls,
        description: String(data.get('description') || '').trim(),
        auth: String(data.get('auth') || '').trim(),
        is_active: form.elements.is_active.checked,
        updated_at: new Date().toISOString()
      };
      if (!name || !Number.isInteger(row.price) || row.price < 0) throw new Error('Enter a product name and a valid whole-number price.');
      if (!row.category) throw new Error('Choose a product category.');
      if (!['In Stock', 'Low Stock', 'Out of Stock'].includes(row.stock_status)) throw new Error('Choose a valid stock status.');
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

  async function setLowStock(id) {
    const product = productRows.find((row) => String(row.id) === String(id));
    if (!product) return;
    const nextStatus = product.stock_status === 'Low Stock' ? 'In Stock' : 'Low Stock';
    if (!confirm(`Mark “${product.name}” as ${nextStatus}?`)) return;
    const {error} = await client.from('products').update({stock_status:nextStatus, updated_at:new Date().toISOString()}).eq('id', id);
    if (error) setMessage('product-list-msg', error.message, true); else await loadProducts();
  }

  async function toggleStock(id) {
    const product = productRows.find((row) => String(row.id) === String(id));
    if (!product) return;
    const nextStatus = product.stock_status === 'Out of Stock' ? 'In Stock' : 'Out of Stock';
    const promptText = nextStatus === 'Out of Stock'
      ? `Mark “${product.name}” as Out of Stock? New order requests will be blocked.`
      : `Mark “${product.name}” as In Stock? Customers will be able to request it again.`;
    if (!confirm(promptText)) return;
    const {error} = await client.from('products')
      .update({stock_status:nextStatus, updated_at:new Date().toISOString()})
      .eq('id', id);
    if (error) setMessage('product-list-msg', error.message, true);
    else await loadProducts();
  }

  async function toggleProduct(id) {
    const product = productRows.find((row) => String(row.id) === String(id));
    if (!product) return;
    const {error} = await client.from('products').update({is_active:!product.is_active, updated_at:new Date().toISOString()}).eq('id', id);
    if (error) setMessage('product-list-msg', error.message, true);
    else await loadProducts();
  }

  async function deleteProduct(id) {
    const product = productRows.find((row) => String(row.id) === String(id));
    if (!product || !confirm(`Delete “${product.name}”? Existing order requests will remain.`)) return;
    const {error} = await client.from('products').delete().eq('id', id);
    if (error) setMessage('product-list-msg', error.message, true);
    else await loadProducts();
  }

  // Convert a customer-entered phone number to the international
  // digits-only format required by https://wa.me/.
  function normalizeWhatsAppNumber(rawNumber) {
    let digits = String(rawNumber || '').replace(/\D/g, '');

    // Bangladesh mobile: 01XXXXXXXXX -> 8801XXXXXXXXX
    if (digits.length === 11 && digits.startsWith('01')) {
      digits = '88' + digits;
    } else if (digits.length === 10 && /^1[3-9]/.test(digits)) {
      digits = '880' + digits;
    } else if (digits.startsWith('00880')) {
      digits = digits.slice(2);
    } else if (digits.startsWith('0') && digits.length >= 10) {
      digits = '88' + digits.slice(1);
    }

    // International E.164 numbers contain 10–15 digits.
    return /^\d{10,15}$/.test(digits) ? digits : '';
  }

  async function loadOrders() {
    const { data, error, count } = await client
      .from('orders')
      .select('*', { count: 'exact' })
      .order('created_at', { ascending: false })
      .limit(200);

    if (error) {
      setMessage('orders-msg', error.message, true);
      return;
    }

    const rows = data || [];
    populateBannerProductSelect();

    $('stat-orders').textContent = count ?? rows.length;
    const { count: pendingCount, error: pendingCountError } = await client
      .from('orders').select('id', { count: 'exact', head: true }).eq('status', 'Pending');
    $('stat-pending').textContent = pendingCountError ? rows.filter((row) => String(row.status).toLowerCase() === 'pending').length : (pendingCount ?? 0);
    updateOverviewOrders(rows);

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

            const whatsappNumber = normalizeWhatsAppNumber(order.contact);
            const callButton = whatsappNumber
              ? `<a
                   class="order-call-button"
                   style="display:inline-flex;align-items:center;justify-content:center;gap:6px;background:#16a34a;color:#fff;text-decoration:none;padding:9px 14px;border:0;border-radius:9px;font-weight:700;white-space:nowrap;cursor:pointer;"
                   href="https://wa.me/${whatsappNumber}"
                   target="_blank"
                   rel="noopener noreferrer"
                   title="Open this customer's WhatsApp chat. Start a voice call inside WhatsApp."
                   aria-label="Open WhatsApp chat for ${escapeHtml(order.customer_name || 'customer')}"
                 >☎ Call</a>`
              : `<button
                   type="button"
                   class="order-call-button"
                   style="display:inline-flex;align-items:center;justify-content:center;gap:6px;background:#9ca3af;color:#fff;padding:9px 14px;border:0;border-radius:9px;font-weight:700;white-space:nowrap;"
                   disabled
                   title="This order does not contain a valid phone number."
                 >☎ Call</button>`;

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
                  <br><small>Division: ${escapeHtml(order.division || '—')}</small>
                  <br><small>District: ${escapeHtml(order.district || '—')}</small>
                  <br><small>Upazila / Thana: ${escapeHtml(order.upazila || '—')}</small>
                  <br><small>Area: ${escapeHtml(order.delivery_area || '—')}</small>
                </td>
                <td class="order-items">${itemText || '—'}</td>
                <td>${money(order.total_amount)}</td>
                <td>
                  <select data-order-status="${escapeHtml(order.id)}" aria-label="Update order status">
                    ${legacyStatus}
                    ${statuses.map((status) => `
                      <option value="${status}" ${order.status === status ? 'selected' : ''}>${status}</option>
                    `).join('')}
                  </select>
                </td>
                <td>
                  <div class="order-action-buttons" style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;">
                    ${callButton}
                    <button
                      type="button"
                      class="copy-courier-button"
                      data-copy-courier="${escapeHtml(order.id)}"
                      style="display:inline-flex;align-items:center;justify-content:center;gap:6px;background:#b58b37;color:#fff;padding:9px 14px;border:0;border-radius:9px;font-weight:700;white-space:nowrap;cursor:pointer;"
                      aria-label="Copy courier details for order ${escapeHtml(String(order.id).slice(0, 8))}"
                    >Copy Courier Details</button>
                    <button
                      type="button"
                      class="order-delete-button"
                      style="display:inline-flex;align-items:center;justify-content:center;gap:6px;background:#dc2626;color:#fff;padding:9px 14px;border:0;border-radius:9px;font-weight:700;white-space:nowrap;cursor:pointer;"
                      data-delete-order="${escapeHtml(order.id)}"
                      aria-label="Delete order ${escapeHtml(String(order.id).slice(0, 8))}"
                    >▤ Delete</button>
                  </div>
                </td>
              </tr>
            `;
          }).join('')}
        </tbody>
      </table>
    `;

    // Status selector remains separate from the two action buttons.
    $('orders-list').querySelectorAll('[data-order-status]').forEach((select) => {
      select.addEventListener('change', async () => {
        const orderId = select.dataset.orderStatus;
        const nextStatus = select.value;
        select.disabled = true;

        try {
          const { error: updateError } = await client
            .from('orders')
            .update({ status: nextStatus })
            .eq('id', orderId);

          if (updateError) throw updateError;

          await loadOrders();
          setMessage('orders-msg', 'Order status updated.');
        } catch (updateError) {
          await loadOrders();
          setMessage(
            'orders-msg',
            updateError.message || 'Could not update order status.',
            true
          );
        }
      });
    });

    // Delete only the selected order after explicit confirmation.
    $('orders-list').querySelectorAll('[data-delete-order]').forEach((button) => {
      button.addEventListener('click', async () => {
        const orderId = button.dataset.deleteOrder;
        const orderLabel = '#' + String(orderId).slice(0, 8).toUpperCase();

        if (!window.confirm(
          `Permanently delete order ${orderLabel}? This cannot be undone.`
        )) return;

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
            throw new Error(
              'No order was deleted. The admin account may need DELETE permission on the orders table.'
            );
          }

          await loadOrders();
          setMessage('orders-msg', `Order ${orderLabel} deleted successfully.`);
        } catch (deleteError) {
          await loadOrders();
          setMessage(
            'orders-msg',
            deleteError.message || 'Could not delete this order.',
            true
          );
        }
      });
    });

    // Copy the selected customer's delivery details and all ordered items
    // in a plain-text format suitable for a courier booking form.
    $('orders-list').querySelectorAll('[data-copy-courier]').forEach((button) => {
      button.addEventListener('click', async () => {
        const orderId = button.dataset.copyCourier;
        const order = rows.find((row) => String(row.id) === String(orderId));
        if (!order) {
          setMessage('orders-msg', 'Could not find this order.', true);
          return;
        }

        const items = Array.isArray(order.items) ? order.items : [];
        const itemLines = items.map((item) =>
          `- ${item.name || 'Product'} x ${Number(item.quantity) || 1}`
        );

        const courierText = [
          'S.mart — Courier Booking Details',
          `Order ID: ${String(order.id)}`,
          `Customer Name: ${order.customer_name || ''}`,
          `Phone / WhatsApp: ${order.contact || ''}`,
          `Email: ${order.email || ''}`,
          `Division: ${order.division || ''}`,
          `District: ${order.district || ''}`,
          `Upazila / Thana: ${order.upazila || ''}`,
          `Area: ${order.delivery_area || ''}`,
          'Products:',
          ...(itemLines.length ? itemLines : ['- No item details']),
          `Total Amount: ${money(order.total_amount)}`
        ].join('\n');

        try {
          if (navigator.clipboard && window.isSecureContext) {
            await navigator.clipboard.writeText(courierText);
          } else {
            const textarea = document.createElement('textarea');
            textarea.value = courierText;
            textarea.setAttribute('readonly', '');
            textarea.style.position = 'fixed';
            textarea.style.opacity = '0';
            document.body.appendChild(textarea);
            textarea.select();
            const copied = document.execCommand('copy');
            textarea.remove();
            if (!copied) throw new Error('Clipboard access was blocked by the browser.');
          }
          setMessage('orders-msg', 'Courier details copied. Paste them into the courier booking form and verify the details before booking.');
        } catch (copyError) {
          setMessage('orders-msg', copyError.message || 'Could not copy courier details.', true);
        }
      });
    });
  }
    $('refresh-orders').addEventListener('click', loadOrders);
  $('refresh-customers')?.addEventListener('click',loadCustomers);


  // Store Management: four independent dashboard sections backed by one small Supabase table.
  let managementRows = [];
  const MANAGEMENT_TABLE = 'store_management_items';
  async function loadStoreManagement() {
    const {data, error} = await client.from(MANAGEMENT_TABLE).select('*').order('sort_order', {ascending:true}).order('created_at', {ascending:true});
    if (error) {
      ['notice-list','faq-list','featured-list'].forEach((id) => { if ($(id)) $(id).innerHTML = '<p class="empty">Run the included supabase-store-management.sql migration, then refresh.</p>'; });
      setMessage('store-status-msg', 'Store Management table is not ready. Run the included SQL file. ' + error.message, true);
      return;
    }
    managementRows = data || [];
    renderManagementList('notice-list','notice', 'title', 'body');
    renderManagementList('faq-list','faq', 'title', 'body');
    renderManagementList('featured-list','featured', 'title', 'body');
    const status = managementRows.find((row) => row.item_type === 'status');
    if (status) { $('store-status-value').value = status.status_value || 'Open'; $('store-status-message').value = status.body || ''; }
    populateFeaturedSelect();
  }
  function renderManagementList(hostId, type, titleKey, bodyKey) {
    const host = $(hostId); if (!host) return;
    const rows = managementRows.filter((row) => row.item_type === type);
    if (!rows.length) { host.innerHTML = '<p class="empty">Nothing added yet.</p>'; return; }
    host.innerHTML = rows.map((row) => `<article class="management-item"><div><strong>${escapeHtml(row[titleKey] || '')}</strong><p>${escapeHtml(row[bodyKey] || '')}</p><small>${row.is_active ? 'Published' : 'Hidden'}</small></div><button class="btn danger" type="button" data-management-delete="${escapeHtml(row.id)}">Delete</button></article>`).join('');
    host.querySelectorAll('[data-management-delete]').forEach((button) => button.addEventListener('click', async () => {
      if (!window.confirm('Delete this item?')) return;
      const {error} = await client.from(MANAGEMENT_TABLE).delete().eq('id', button.dataset.managementDelete);
      if (error) { setMessage(type === 'notice' ? 'notice-msg' : type === 'faq' ? 'faq-msg' : 'featured-msg', error.message, true); return; }
      await loadStoreManagement();
    }));
  }
  $('notice-form')?.addEventListener('submit', async (event) => {
    event.preventDefault(); setMessage('notice-msg','Saving…');
    const {error} = await client.from(MANAGEMENT_TABLE).insert({item_type:'notice',title:$('notice-title').value.trim(),body:$('notice-body').value.trim(),is_active:$('notice-active').checked});
    if (error) { setMessage('notice-msg',error.message,true); return; }
    event.currentTarget.reset(); $('notice-active').checked = true; setMessage('notice-msg','Notice published.'); await loadStoreManagement();
  });
  $('faq-form')?.addEventListener('submit', async (event) => {
    event.preventDefault(); setMessage('faq-msg','Saving…');
    const {error} = await client.from(MANAGEMENT_TABLE).insert({item_type:'faq',title:$('faq-question').value.trim(),body:$('faq-answer').value.trim(),is_active:$('faq-active').checked});
    if (error) { setMessage('faq-msg',error.message,true); return; }
    event.currentTarget.reset(); $('faq-active').checked = true; setMessage('faq-msg','FAQ added.'); await loadStoreManagement();
  });
  $('store-status-form')?.addEventListener('submit', async (event) => {
    event.preventDefault(); setMessage('store-status-msg','Saving…');
    const row = managementRows.find((item) => item.item_type === 'status');
    const values = {item_type:'status',title:'Store Status',status_value:$('store-status-value').value,body:$('store-status-message').value.trim(),is_active:true};
    const result = row ? await client.from(MANAGEMENT_TABLE).update(values).eq('id',row.id) : await client.from(MANAGEMENT_TABLE).insert(values);
    if (result.error) { setMessage('store-status-msg',result.error.message,true); return; }
    setMessage('store-status-msg','Store status updated.'); await loadStoreManagement();
  });
  function populateFeaturedSelect() {
    const select = $('featured-product'); if (!select) return;
    const used = new Set(managementRows.filter((row) => row.item_type === 'featured').map((row) => String(row.product_id)));
    const available = productRows.filter((product) => product.is_active && !used.has(String(product.id)));
    select.innerHTML = '<option value="">Choose a product</option>' + available.map((product) => `<option value="${escapeHtml(product.id)}">${escapeHtml(product.name)} — ${money(product.price)}</option>`).join('');
  }
  $('featured-form')?.addEventListener('submit', async (event) => {
    event.preventDefault(); const product = productRows.find((item) => String(item.id) === String($('featured-product').value));
    if (!product) { setMessage('featured-msg','Choose an active product.',true); return; }
    const {error} = await client.from(MANAGEMENT_TABLE).insert({item_type:'featured',title:product.name,body:'',product_id:product.id,is_active:true});
    if (error) { setMessage('featured-msg',error.message,true); return; }
    setMessage('featured-msg','Product added to Featured.'); await loadStoreManagement();
  });

  const BANNER_BUCKET = 'homepage-banners';

  function populateBannerProductSelect() {
    const select = $('banner-product');
    if (!select) return;
    const available = productRows.filter((product) => product.is_active);
    select.innerHTML = '<option value="">Choose the product this ad opens</option>' + available.map((product) => `<option value="${escapeHtml(product.id)}">${escapeHtml(product.name)} — ${money(product.price)}</option>`).join('');
  }

  async function loadBanners() {
    const host = $('banner-list');
    if (!host) return;
    host.innerHTML = '<p class="empty">Loading banners…</p>';
    const {data, error} = await client.from('homepage_banners')
      .select('id,title,subtitle,image_url,storage_path,sort_order,is_active,created_at,destination_product_id')
      .order('sort_order', {ascending:true})
      .order('created_at', {ascending:true});
    if (error) {
      host.innerHTML = '<p class="empty">Could not load banners. Run <strong>supabase-product-details-and-ad-destinations.sql</strong> from this ZIP, then refresh. ' + escapeHtml(error.message) + '</p>';
      return;
    }
    const rows = data || [];
    if (!rows.length) {
      host.innerHTML = '<p class="empty">No banners yet. Upload your first homepage promotion above.</p>';
      return;
    }
    host.innerHTML = rows.map((banner, index) => `
      <article class="banner-admin-card">
        <img src="${escapeHtml(banner.image_url)}" alt="${escapeHtml(banner.title || 'Homepage banner')}" loading="lazy" onerror="this.onerror=null;this.src='assets/image-placeholder.svg'">
        <div class="banner-admin-info">
          <strong>${escapeHtml(banner.title || `Promotion ${index + 1}`)}</strong>
          <small>${escapeHtml(banner.subtitle || 'No subtitle')} · ${escapeHtml(productRows.find((p) => String(p.id) === String(banner.destination_product_id))?.name || 'Destination not set')} · ${banner.is_active ? 'Visible on homepage' : 'Hidden'}</small>
          <div class="banner-admin-actions">
            <button type="button" class="banner-hide" data-banner-toggle="${escapeHtml(banner.id)}" data-active="${banner.is_active ? 'true' : 'false'}">${banner.is_active ? 'Hide' : 'Show'}</button>
            <button type="button" class="banner-delete" data-banner-delete="${escapeHtml(banner.id)}">Delete</button>
          </div>
        </div>
      </article>
    `).join('');

    host.querySelectorAll('[data-banner-toggle]').forEach((button) => {
      button.addEventListener('click', async () => {
        button.disabled = true;
        const nextActive = button.dataset.active !== 'true';
        try {
          const {error: updateError} = await client.from('homepage_banners')
            .update({is_active:nextActive}).eq('id',button.dataset.bannerToggle);
          if (updateError) throw updateError;
          await loadBanners();
          setMessage('banner-msg', nextActive ? 'Banner is now visible on the homepage.' : 'Banner hidden from the homepage.');
        } catch (problem) {
          setMessage('banner-msg', problem.message || 'Could not update banner.', true);
          button.disabled = false;
        }
      });
    });

    host.querySelectorAll('[data-banner-delete]').forEach((button) => {
      button.addEventListener('click', async () => {
        const banner = rows.find((row) => String(row.id) === String(button.dataset.bannerDelete));
        if (!banner || !window.confirm('Delete this homepage banner? This cannot be undone.')) return;
        button.disabled = true;
        button.textContent = 'Deleting…';
        try {
          const {error: deleteError} = await client.from('homepage_banners').delete().eq('id',banner.id);
          if (deleteError) throw deleteError;
          if (banner.storage_path) {
            const {error: storageError} = await client.storage.from(BANNER_BUCKET).remove([banner.storage_path]);
            if (storageError) {
              setMessage('banner-msg', 'Banner removed from the homepage, but its stored image could not be deleted: ' + storageError.message, true);
            } else {
              setMessage('banner-msg', 'Banner deleted.');
            }
          } else {
            setMessage('banner-msg', 'Banner deleted.');
          }
          await loadBanners();
        } catch (problem) {
          setMessage('banner-msg', problem.message || 'Could not delete banner.', true);
          button.disabled = false;
          button.textContent = 'Delete';
        }
      });
    });
  }

  $('banner-form')?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const file = $('banner-image')?.files?.[0];
    const destinationProductId = String($('banner-product')?.value || '');
    if (!destinationProductId) { setMessage('banner-msg', 'Please select the product this advertisement should open.', true); return; }
    if (!file) {
      setMessage('banner-msg', 'Choose a banner picture first.', true);
      return;
    }
    const allowedTypes = ['image/jpeg','image/png','image/webp','image/gif'];
    if (!allowedTypes.includes(file.type)) {
      setMessage('banner-msg', 'Please choose a JPG, PNG, WEBP or GIF image.', true);
      return;
    }
    if (file.size > 6 * 1024 * 1024) {
      setMessage('banner-msg', 'Image is too large. Maximum size is 6 MB.', true);
      return;
    }

    const button = $('upload-banner');
    button.disabled = true;
    setMessage('banner-msg', 'Uploading image…');
    let uploadedPath = '';
    try {
      const cleanName = file.name.toLowerCase().replace(/[^a-z0-9._-]+/g,'-').replace(/^-+|-+$/g,'').slice(-90) || 'banner-image';
      uploadedPath = `promotions/${Date.now()}-${cleanName}`;
      const {error: uploadError} = await client.storage.from(BANNER_BUCKET).upload(uploadedPath,file,{
        cacheControl:'3600', upsert:false, contentType:file.type
      });
      if (uploadError) throw uploadError;
      const {data:publicData} = client.storage.from(BANNER_BUCKET).getPublicUrl(uploadedPath);
      const {data:existing,error:readError} = await client.from('homepage_banners').select('sort_order').order('sort_order',{ascending:false}).limit(1);
      if (readError) throw readError;
      const nextSort = (Number(existing?.[0]?.sort_order) || 0) + 10;
      const {error:insertError} = await client.from('homepage_banners').insert({
        title:String($('banner-title').value || '').trim(),
        subtitle:String($('banner-subtitle').value || '').trim(),
        image_url:publicData.publicUrl,
        storage_path:uploadedPath,
        destination_product_id:destinationProductId,
        sort_order:nextSort,
        is_active:$('banner-active').checked
      });
      if (insertError) throw insertError;
      $('banner-form').reset();
      $('banner-active').checked = true;
      populateBannerProductSelect();
      await loadBanners();
      setMessage('banner-msg', 'Banner uploaded successfully. It will appear in the homepage slideshow.');
    } catch (problem) {
      if (uploadedPath) {
        try { await client.storage.from(BANNER_BUCKET).remove([uploadedPath]); } catch {}
      }
      setMessage('banner-msg', problem.message || 'Could not upload banner. Check the SQL migration and Storage policies.', true);
    } finally {
      button.disabled = false;
    }
  });

  $('refresh-banners')?.addEventListener('click', loadBanners);

  async function loadSettings() {
    const form = $('settings-form');
    const {data, error} = await client.from('site_settings').select('key,value');
    if (error) { setMessage('settings-msg', error.message, true); return; }
    const values = {...defaults};
    (data || []).forEach((row) => { values[row.key] = row.value; });
    Object.keys(defaults).forEach((key) => { if (form.elements[key]) form.elements[key].value = values[key] ?? ''; });
  }

  $('settings-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const whatsappNumber = String(form.elements.whatsapp_number.value || '').trim();
    const whatsappDigits = whatsappNumber.replace(/\D/g, '');
    if (!/^\+?[0-9][0-9\s()\-]*$/.test(whatsappNumber) || whatsappDigits.length < 7 || whatsappDigits.length > 15) {
      setMessage('settings-msg', 'A valid WhatsApp number is required. Enter 7–15 digits, with an optional + country code.', true);
      form.elements.whatsapp_number.focus();
      return;
    }
    const button = form.querySelector('button[type="submit"]');
    button.disabled = true;
    setMessage('settings-msg', 'Saving…');
    try {
      for (const key of Object.keys(defaults)) {
        const value = key === 'whatsapp_number' ? whatsappNumber : String(form.elements[key].value || '');
        const {error} = await client.from('site_settings').upsert({key, value}, {onConflict:'key'});
        if (error) throw error;
      }
      setMessage('settings-msg', 'Saved. Refresh the public website to see the new text.');
    } catch (error) {
      setMessage('settings-msg', error.message || 'Could not save website content.', true);
    } finally {
      button.disabled = false;
    }
  });

  async function init() {
    if (!client) {
      showLogin();
      setMessage('login-msg', window.S_MART_CONFIG_ERROR || 'Supabase is not connected. Check supabase-config.js.', true);
      return;
    }
    setMessage('login-msg', '');
    const {data, error} = await client.auth.getSession();
    if (error) { setMessage('login-msg', error.message, true); return; }
    if (data?.session?.user) {
      try { await start(data.session.user); }
      catch (problem) { await handleStartError(problem, problem?.user || data.session.user); }
    }
  }

  init().catch((error) => {
    showLogin();
    setMessage('login-msg', 'Startup error: ' + (error.message || 'Unknown error'), true);
  });

  async function loadCustomers(){
    const host=$('customers-list');if(!host)return;host.innerHTML='<p class="empty">Loading customers…</p>';
    const {data,error}=await client.rpc('admin_list_customer_accounts');
    if(error){host.innerHTML='';setMessage('customers-msg','Could not load customers. Run the customer-list SQL migration from this ZIP. '+error.message,true);return;}
    const rows=Array.isArray(data)?data:[];const counter=$('stat-customers');if(counter)counter.textContent=rows.length;setMessage('customers-msg',`${rows.length} verified customer account(s).`);
    host.innerHTML=rows.length?`<table><thead><tr><th>Email</th><th>Joined</th><th>Last sign in</th></tr></thead><tbody>${rows.map(r=>`<tr><td>${escapeHtml(r.email||'')}</td><td>${r.created_at?new Date(r.created_at).toLocaleString():'—'}</td><td>${r.last_sign_in_at?new Date(r.last_sign_in_at).toLocaleString():'—'}</td></tr>`).join('')}</tbody></table>`:'<p class="empty">No verified customer accounts yet.</p>';
  }
})();
