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
  const qtyInput = $('order-quantity');
  const cartList = $('order-cart-list');
  const addItemButton = $('add-order-item');
  let cartItems = [];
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

  function renderOrderCart() {
    if (!cartList) return;
    if (!cartItems.length) {
      cartList.innerHTML = '<p class="empty-state" style="margin:0;">No products added yet. Choose a product above.</p>';
      updateOrderTotal();
      return;
    }

    cartList.innerHTML = cartItems.map((item) => `
      <div class="order-cart-row" style="display:grid;grid-template-columns:minmax(0,1fr) auto auto;gap:10px;align-items:center;border:1px solid #e7dfd0;border-radius:10px;padding:10px;background:#fff;">
        <div style="min-width:0;">
          <strong style="display:block;color:var(--navy);">${escapeHtml(item.name)}</strong>
          <small style="color:#687386;">${money(item.unit_price)} each · Subtotal ${money(item.unit_price * item.quantity)}</small>
        </div>
        <div style="display:flex;align-items:center;gap:6px;white-space:nowrap;">
          <button type="button" data-cart-minus="${escapeHtml(item.product_id)}" aria-label="Decrease ${escapeHtml(item.name)} quantity" ${item.quantity <= 1 ? 'disabled' : ''} style="width:30px;height:30px;border:1px solid #c9c0b1;border-radius:7px;background:#f8f5ee;">−</button>
          <strong>${item.quantity}</strong>
          <button type="button" data-cart-plus="${escapeHtml(item.product_id)}" aria-label="Increase ${escapeHtml(item.name)} quantity" ${item.quantity >= 20 ? 'disabled' : ''} style="width:30px;height:30px;border:1px solid #c9c0b1;border-radius:7px;background:#f8f5ee;">+</button>
        </div>
        <button type="button" data-cart-remove="${escapeHtml(item.product_id)}" style="border:0;border-radius:7px;background:#fee2e2;color:#b91c1c;padding:7px 9px;font-weight:700;">Remove</button>
      </div>
    `).join('');

    cartList.querySelectorAll('[data-cart-minus]').forEach((button) => {
      button.addEventListener('click', () => changeCartQuantity(button.dataset.cartMinus, -1));
    });
    cartList.querySelectorAll('[data-cart-plus]').forEach((button) => {
      button.addEventListener('click', () => changeCartQuantity(button.dataset.cartPlus, 1));
    });
    cartList.querySelectorAll('[data-cart-remove]').forEach((button) => {
      button.addEventListener('click', () => removeCartItem(button.dataset.cartRemove));
    });
    updateOrderTotal();
  }

  function updateOrderTotal() {
    const total = cartItems.reduce(
      (sum, item) => sum + (Number(item.unit_price) * Number(item.quantity)),
      0
    );
    if (orderTotal) orderTotal.textContent = money(total);
    const submitButton = $('order-submit');
    if (submitButton) submitButton.disabled = cartItems.length === 0;
  }

  function addProductToCart(productId, quantity) {
    const product = products.find((p) => String(p.id) === String(productId));
    const qty = Number(quantity);

    if (!product) {
      if (orderMessage) orderMessage.textContent = 'Please choose a product.';
      return false;
    }
    if (product.stock_status === 'Out of Stock') {
      if (orderMessage) orderMessage.textContent = `This product is out of stock: ${product.name}.`;
      return false;
    }
    if (!Number.isInteger(qty) || qty < 1 || qty > 20) {
      if (orderMessage) orderMessage.textContent = 'Quantity must be between 1 and 20 for each product.';
      return false;
    }

    const existing = cartItems.find((item) => String(item.product_id) === String(product.id));
    if (!existing && cartItems.length >= 10) {
      if (orderMessage) orderMessage.textContent = 'You can add up to 10 different products to one order.';
      return false;
    }
    if (existing && existing.quantity + qty > 20) {
      if (orderMessage) orderMessage.textContent = 'Maximum quantity is 20 for each product.';
      return false;
    }

    if (existing) {
      existing.quantity += qty;
      existing.unit_price = Number(product.price);
      existing.name = product.name;
      existing.slug = product.slug || '';
    } else {
      cartItems.push({
        product_id: product.id,
        slug: product.slug || '',
        name: product.name,
        quantity: qty,
        unit_price: Number(product.price)
      });
    }

    if (productSelect) productSelect.value = '';
    if (qtyInput) qtyInput.value = '1';
    if (orderMessage) orderMessage.textContent = `${product.name} added to your order.`;
    renderOrderCart();
    return true;
  }

  function changeCartQuantity(productId, delta) {
    const item = cartItems.find((entry) => String(entry.product_id) === String(productId));
    if (!item) return;
    const next = item.quantity + delta;
    if (next < 1 || next > 20) return;
    item.quantity = next;
    renderOrderCart();
  }

  function removeCartItem(productId) {
    cartItems = cartItems.filter((entry) => String(entry.product_id) !== String(productId));
    renderOrderCart();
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
        const product = products.find((p) => String(p.id) === String(button.dataset.orderProduct));
        if (!product || product.stock_status === 'Out of Stock') return;
        if (productSelect) productSelect.value = product.id;
        addProductToCart(product.id, 1);
        $('place-order')?.scrollIntoView({behavior:'smooth', block:'start'});
      });
    });
  }


  async function submitOrder(event) {
    event.preventDefault();
    if (!client) {
      orderMessage.textContent = 'Order requests are not connected yet. Please ask the store owner to finish Supabase setup.';
      return;
    }
    const form = event.currentTarget;
    const formData = new FormData(form);
    const customerName = String(formData.get('customer_name') || '').trim();
    const className = String(formData.get('class_name') || '').trim();
    const contact = String(formData.get('contact') || '').trim();
    const email = String(formData.get('email') || '').trim().toLowerCase();
    const division = String(formData.get('division') || '').trim();
    const district = String(formData.get('district') || '').trim();
    const upazila = String(formData.get('upazila') || '').trim();
    const addressArea = String(formData.get('delivery_area') || '').trim();
    const phoneDigits = contact.replace(/\D/g, '');

    if (!customerName || customerName.length > 80) { orderMessage.textContent = 'Please enter your name.'; return; }
    if (!className || className.length > 30) { orderMessage.textContent = 'Please select your class.'; return; }
    if (phoneDigits.length < 10 || phoneDigits.length > 15) { orderMessage.textContent = 'Please enter a valid WhatsApp number with 10–15 digits.'; return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) { orderMessage.textContent = 'Please enter a valid email address.'; return; }
    const allowedDivisions = ['Barishal', 'Chattogram', 'Dhaka', 'Khulna', 'Mymensingh', 'Rajshahi', 'Rangpur', 'Sylhet'];
    if (!allowedDivisions.includes(division)) { orderMessage.textContent = 'Please select your division.'; return; }
    if (district.length < 2 || district.length > 60) { orderMessage.textContent = 'Please enter your district.'; return; }
    if (upazila.length < 2 || upazila.length > 60) { orderMessage.textContent = 'Please enter your upazila or thana.'; return; }
    if (addressArea.length < 2 || addressArea.length > 160) { orderMessage.textContent = 'Please enter your area, village, mohalla or road.'; return; }

    // Include the product currently selected in the picker even if the customer
    // did not press the separate "Add Product" button.
    if (productSelect?.value) {
      const added = addProductToCart(productSelect.value, Number(qtyInput?.value || 1));
      if (!added) return;
    }

    if (!cartItems.length) { orderMessage.textContent = 'Please choose at least one product before submitting your order.'; return; }
    if (cartItems.length > 10) { orderMessage.textContent = 'You can order up to 10 different products at once.'; return; }

    const button = $('order-submit');
    button.disabled = true;
    if (addItemButton) addItemButton.disabled = true;
    orderMessage.textContent = 'Checking product availability…';

    try {
      // Re-check every selected product against the live database before submission.
      const productIds = cartItems.map((item) => item.product_id);
      const { data: liveProducts, error: stockError } = await client
        .from('products')
        .select('id,slug,name,price,stock_status,is_active')
        .in('id', productIds);

      if (stockError) throw stockError;

      const liveMap = new Map((liveProducts || []).map((product) => [String(product.id), product]));
      const orderItems = [];

      for (const cartItem of cartItems) {
        const liveProduct = liveMap.get(String(cartItem.product_id));
        if (!liveProduct || liveProduct.is_active !== true) {
          throw new Error(`This product is no longer available: ${cartItem.name}.`);
        }
        if (liveProduct.stock_status === 'Out of Stock') {
          throw new Error(`This product is out of stock: ${liveProduct.name}.`);
        }
        if (!Number.isInteger(cartItem.quantity) || cartItem.quantity < 1 || cartItem.quantity > 20) {
          throw new Error(`Invalid quantity for ${liveProduct.name}. Quantity must be 1–20.`);
        }

        orderItems.push({
          product_id: liveProduct.id,
          slug: liveProduct.slug || '',
          name: liveProduct.name,
          quantity: cartItem.quantity,
          unit_price: Number(liveProduct.price)
        });
      }

      const totalAmount = orderItems.reduce(
        (sum, item) => sum + item.unit_price * item.quantity,
        0
      );

      const row = {
        customer_name: customerName,
        class_name: className,
        contact,
        email,
        division,
        district,
        upazila,
        delivery_area: addressArea,
        items: orderItems,
        total_amount: totalAmount,
        status: 'Pending'
      };

      orderMessage.textContent = 'Sending your order request…';
      const { error } = await client.from('orders').insert(row);
      if (error) throw error;

      orderMessage.textContent = `Order request submitted successfully! ${orderItems.length} product type(s), total ${money(totalAmount)}. The store will review your request. This is not a payment or confirmed purchase.`;
      cartItems = [];
      form.reset();
      if (qtyInput) qtyInput.value = '1';
      renderOrderCart();
      populateOrderOptions();
    } catch (error) {
      orderMessage.textContent = `Could not send request: ${error.message || 'Please try again.'}`;
    } finally {
      button.disabled = cartItems.length === 0;
      if (addItemButton) addItemButton.disabled = false;
    }
  }

  search?.addEventListener('input', renderProducts);
  productSelect?.addEventListener('change', updateOrderTotal);
  qtyInput?.addEventListener('input', updateOrderTotal);
  addItemButton?.addEventListener('click', () => {
    addProductToCart(productSelect?.value, Number(qtyInput?.value || 1));
  });
  $('public-order-form')?.addEventListener('submit', submitOrder);

  async function init() {
    await Promise.all([loadSettings(), loadProducts(), loadCategories()]);
    populateOrderOptions();
    renderOrderCart();
    renderProducts();
    if (!client) {
      orderMessage.textContent = window.S_MART_CONFIG_ERROR || 'Supabase is not connected; order requests are disabled.';
    }
  }
  init().catch((error) => {
    showCatalogueNote('Live connection is unavailable in this preview. Showing the included catalogue. ' + (error.message || ''), true);
    populateOrderOptions();
    renderCategoryFilters();
    renderOrderCart();
    renderProducts();
  });
})();
