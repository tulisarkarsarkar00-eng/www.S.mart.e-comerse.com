(() => {
  'use strict';
  const client = window.sMartSupabase;
  const defaults = Array.isArray(window.S_MART_DEFAULT_PRODUCTS) ? window.S_MART_DEFAULT_PRODUCTS : [];
  const $ = (id) => document.getElementById(id);
  const money = (amount) => '৳' + Number(amount || 0).toLocaleString('en-BD');
  const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (ch) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  const safeImage = (value) => {
    const src = String(value || '').trim();
    if (!src) return 'assets/image-placeholder.svg';
    if (/^https:\/\//i.test(src)) return src;
    if (/^(assets\/)[a-z0-9_./() -]+$/i.test(src)) return src;
    return 'assets/image-placeholder.svg';
  };

  let products = defaults.map((p, index) => ({...p, id: p.id || p.slug || `default-${index}`}));
  let activeCategory = 'All';
  let categoryNames = ['Individual Cards', 'Booster Packs', 'Card Collection', 'Handmade Products'];
  const grid = $('products');
  const search = $('search');
  const count = $('count');
  const productSelect = $('order-product');
  const qtyInput = document.querySelector('#public-order-form [name="quantity"]');
  const orderTotal = $('order-total');
  const orderMessage = $('order-message');

  function showCatalogueNote(message, error = false) {
    const note = $('catalogue-note');
    if (!note) return;
    note.textContent = message || '';
    note.classList.toggle('connection-error', Boolean(error));
  }

  function renderCategoryFilters() {
    const host = $('filters');
    if (!host) return;
    const names = [...new Set(categoryNames.filter(Boolean))];
    host.innerHTML = `<button class="filter active" type="button" data-filter="All">All</button>` +
      names.map((name) => `<button class="filter" type="button" data-filter="${escapeHtml(name)}">${escapeHtml(name)}</button>`).join('');
    host.querySelectorAll('.filter').forEach((button) => {
      button.addEventListener('click', () => {
        host.querySelectorAll('.filter').forEach((item) => item.classList.remove('active'));
        button.classList.add('active');
        activeCategory = button.dataset.filter || 'All';
        renderProducts();
      });
    });
  }

  async function loadCategories() {
    if (!client) { renderCategoryFilters(); return; }
    const {data, error} = await client.from('product_categories')
      .select('name')
      .eq('is_active', true)
      .order('sort_order', {ascending:true})
      .order('name', {ascending:true});
    if (!error && Array.isArray(data) && data.length) {
      categoryNames = data.map((row) => row.name);
    } else if (products.length) {
      categoryNames = [...new Set(products.map((product) => product.category).filter(Boolean))];
    }
    renderCategoryFilters();
  }

  function applySettings(rows) {
    const settings = {};
    (rows || []).forEach((row) => { settings[row.key] = row.value; });
    const setText = (id, key) => {
      if (settings[key] !== undefined && $(id)) $(id).textContent = settings[key];
    };
    setText('hero-title', 'hero_title');
    setText('hero-subtitle', 'hero_subtitle');
    setText('store-notice', 'store_notice');
    setText('authenticity-text', 'authenticity_text');
    setText('founder-name', 'founder_name');
    setText('footer-founder', 'founder_name');
    setText('schedule-text', 'schedule_text');

    const phone = String(settings.whatsapp_number || '').replace(/[^0-9]/g, '');
    const card = $('contact-card');
    if (phone && card) {
      const international = phone.startsWith('880') ? phone : (phone.startsWith('0') ? '88' + phone : phone);
      $('whatsapp-display').textContent = phone;
      $('whatsapp-link').href = `https://wa.me/${international}`;
      card.hidden = false;
    } else if (card) {
      card.hidden = true;
    }
  }

  async function loadSettings() {
    if (!client) return;
    const {data, error} = await client.from('site_settings').select('key,value');
    if (!error) applySettings(data || []);
  }

  async function loadProducts() {
    if (!client) {
      showCatalogueNote('Showing the included catalogue preview. Connect Supabase to load live products and receive order requests.');
      return;
    }
    const {data, error} = await client.from('products')
      .select('id,slug,name,category,price,unit,image_url,description,auth,sort_order,is_active,stock_status')
      .eq('is_active', true)
      .order('sort_order', {ascending: true})
      .order('created_at', {ascending: true});
    if (error) {
      showCatalogueNote('Could not load live products. Showing the included catalogue preview. ' + error.message, true);
      return;
    }
    if (Array.isArray(data) && data.length) {
      products = data;
      showCatalogueNote('Live catalogue connected.');
    } else {
      showCatalogueNote('No active products are in the database yet. Showing the included catalogue preview.');
    }
  }

  function populateOrderOptions() {
    if (!productSelect) return;
    const current = productSelect.value;
    productSelect.innerHTML = '<option value="">Choose a product</option>' + products.map((p) => {
      const out = p.stock_status === 'Out of Stock';
      return `<option value="${escapeHtml(p.id)}" ${out ? 'disabled' : ''}>${escapeHtml(p.name)} — ${money(p.price)}${out ? ' (Out of Stock)' : ''}</option>`;
    }).join('');
    if (products.some((p) => String(p.id) === current)) productSelect.value = current;
    updateOrderTotal();
  }

  function renderProducts() {
    if (!grid) return;
    const q = String(search?.value || '').trim().toLowerCase();
    const shown = products.filter((p) => {
      const categoryMatch = activeCategory === 'All' || p.category === activeCategory;
      const text = `${p.name || ''} ${p.category || ''} ${p.description || ''}`.toLowerCase();
      return categoryMatch && text.includes(q);
    });
    if (count) count.textContent = `${shown.length} ITEMS`;
    if (!shown.length) {
      grid.innerHTML = '<p class="empty-state">No products found. Try another search or category.</p>';
      return;
    }
    grid.innerHTML = shown.map((p) => `
      <article class="product">
        <div class="product-image"><img src="${escapeHtml(safeImage(p.image_url))}" alt="${escapeHtml(p.name)}" loading="lazy" onerror="this.onerror=null;this.src='assets/image-placeholder.svg'"></div>
        <div class="product-info">
          <div class="product-label-row"><span class="tag">${escapeHtml(p.category)}</span><span class="stock-badge ${p.stock_status === 'Out of Stock' ? 'stock-out' : 'stock-in'}">${p.stock_status === 'Out of Stock' ? 'OUT OF STOCK' : 'IN STOCK'}</span></div>
          <h3>${escapeHtml(p.name)}</h3>
          <p class="description">${escapeHtml(p.description || '')}</p>
          <div class="price-row"><div><div class="price">${money(p.price)}</div><div class="unit">${escapeHtml(p.unit || 'Fixed selling price')}</div></div><span class="free">LISTED PRICE</span></div>
          <div class="auth">ⓘ ${escapeHtml(p.auth || 'Please check item details with the store.')}</div>
          <button type="button" class="product-order" data-order-product="${escapeHtml(p.id)}" ${p.stock_status === 'Out of Stock' ? 'disabled' : ''}>${p.stock_status === 'Out of Stock' ? 'Out of stock' : 'Add to order request'}</button>
        </div>
      </article>`).join('');

    grid.querySelectorAll('[data-order-product]').forEach((button) => {
      button.addEventListener('click', () => {
        if (productSelect) productSelect.value = button.dataset.orderProduct;
        updateOrderTotal();
        $('place-order')?.scrollIntoView({behavior:'smooth', block:'start'});
      });
    });
  }

  function updateOrderTotal() {
    const selected = products.find((p) => String(p.id) === String(productSelect?.value || ''));
    const quantity = Math.max(1, Math.min(20, Number(qtyInput?.value || 1)));
    if (orderTotal) orderTotal.textContent = money(selected ? Number(selected.price) * quantity : 0);
    const submitButton = $('order-submit');
    if (submitButton) submitButton.disabled = Boolean(selected && selected.stock_status === 'Out of Stock');
    if (selected && selected.stock_status === 'Out of Stock' && orderMessage) {
      orderMessage.textContent = 'This product is out of stock. Please choose another product.';
    } else if (orderMessage && /out of stock/i.test(orderMessage.textContent)) {
      orderMessage.textContent = '';
    }
  }

  async function submitOrder(event) {
    event.preventDefault();
    if (!client) {
      orderMessage.textContent = 'Order requests are not connected yet. Please ask the store owner to finish Supabase setup.';
      return;
    }
    const form = event.currentTarget;
    const formData = new FormData(form);
    const selected = products.find((p) => String(p.id) === String(formData.get('product_id')));
    const customerName = String(formData.get('customer_name') || '').trim();
    const className = String(formData.get('class_name') || '').trim();
    const contact = String(formData.get('contact') || '').trim();
    const email = String(formData.get('email') || '').trim().toLowerCase();
    const phoneDigits = contact.replace(/\D/g, '');
    const quantity = Number(formData.get('quantity'));
    if (!customerName || customerName.length > 80) { orderMessage.textContent = 'Please enter your name.'; return; }
    if (!className || className.length > 30) { orderMessage.textContent = 'Please select your class.'; return; }
    if (phoneDigits.length < 10 || phoneDigits.length > 15) { orderMessage.textContent = 'Please enter a valid WhatsApp number with 10–15 digits.'; return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) { orderMessage.textContent = 'Please enter a valid email address.'; return; }
    if (!selected) { orderMessage.textContent = 'Please choose a product.'; return; }
    if (selected.stock_status === 'Out of Stock') { orderMessage.textContent = 'This product is out of stock. Please choose another product.'; return; }
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 20) { orderMessage.textContent = 'Quantity must be between 1 and 20.'; return; }

    const button = $('order-submit');
    button.disabled = true;
    orderMessage.textContent = 'Sending your request…';
    const item = {
      product_id: selected.id,
      slug: selected.slug || '',
      name: selected.name,
      quantity,
      unit_price: Number(selected.price)
    };
    const row = {
      customer_name: customerName,
      class_name: className,
      contact,
      email,
      items: [item],
      total_amount: Number(selected.price) * quantity,
      status: 'Pending'
    };
    try {
      const {error} = await client.from('orders').insert(row);
      if (error) throw error;
      orderMessage.textContent = 'Request received. The store will review it. This is not a payment or confirmed purchase.';
      form.reset();
      updateOrderTotal();
    } catch (error) {
      orderMessage.textContent = `Could not send request: ${error.message || 'Please try again.'}`;
    } finally {
      button.disabled = false;
    }
  }

  search?.addEventListener('input', renderProducts);
  productSelect?.addEventListener('change', updateOrderTotal);
  qtyInput?.addEventListener('input', updateOrderTotal);
  $('public-order-form')?.addEventListener('submit', submitOrder);

  async function init() {
    await Promise.all([loadSettings(), loadProducts(), loadCategories()]);
    populateOrderOptions();
    renderProducts();
    if (!client) {
      orderMessage.textContent = window.S_MART_CONFIG_ERROR || 'Supabase is not connected; order requests are disabled.';
    }
  }
  init().catch((error) => {
    showCatalogueNote('Store initialisation issue: ' + (error.message || 'Unknown error'), true);
    populateOrderOptions();
    renderProducts();
  });
})();
