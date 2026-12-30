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
  let shopCart = [];
  let customerSession = null;
  let storeOrdersAllowed = true;
  let pendingCustomerEmail = '';
  try { shopCart = JSON.parse(localStorage.getItem('smart-shopping-cart') || '[]'); if (!Array.isArray(shopCart)) shopCart = []; } catch { shopCart = []; }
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
      names.map((name) => `<button class="filter${activeCategory===name?' active':''}" type="button" data-filter="${escapeHtml(name)}">${escapeHtml(name)}</button>`).join('');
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
    renderCategorySidebar();
  }

  function renderCategorySidebar() {
    const host = $('category-sidebar-list'); if (!host) return;
    const names = ['All', ...new Set(categoryNames.filter(Boolean))];
    host.innerHTML = names.map((name, i) => `<button type="button" class="category-side-item${(activeCategory===name?' active':'')}" data-side-category="${escapeHtml(name)}"><span>${['✦','▣','◈','▤','★','◉','◆','✿'][i%8]}</span>${escapeHtml(name)}</button>`).join('');
    host.querySelectorAll('[data-side-category]').forEach(btn=>btn.addEventListener('click',()=>{activeCategory=btn.dataset.sideCategory; renderCategoryFilters(); renderCategorySidebar(); renderProducts();}));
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


  let promoIndex = 0;
  let promoTimer = null;
  let promoBanners = [];

  function setPromoIndex(nextIndex) {
    const track = $('promo-track');
    if (!track || !promoBanners.length) return;
    promoIndex = (nextIndex + promoBanners.length) % promoBanners.length;
    track.style.transform = `translateX(-${promoIndex * 100}%)`;
    $('promo-dots')?.querySelectorAll('.promo-dot').forEach((dot, index) => {
      dot.classList.toggle('active', index === promoIndex);
      dot.setAttribute('aria-current', index === promoIndex ? 'true' : 'false');
    });
  }

  function stopPromoTimer() {
    if (promoTimer) window.clearInterval(promoTimer);
    promoTimer = null;
  }

  function startPromoTimer() {
    stopPromoTimer();
    if (promoBanners.length < 2 || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    promoTimer = window.setInterval(() => setPromoIndex(promoIndex + 1), 5000);
  }

  function renderPromoBanners(rows) {
    const track = $('promo-track');
    const dots = $('promo-dots');
    if (!track || !dots) return;
    promoBanners = Array.isArray(rows) ? rows : [];
    if (!promoBanners.length) {
      // Keep the designed welcome banner as a safe fallback until the owner uploads promotions.
      track.innerHTML = `<article class="promo-slide promo-fallback">
        <div class="promo-slide-copy"><span class="promo-kicker">WELCOME TO S.MART</span>
        <h1>Welcome to S.mart.</h1>
        <p>Discover Pokémon cards, booster packs and handmade collector accessories.</p>
        <a href="#shop" class="promo-cta">Shop Now <span>→</span></a></div>
        <div class="promo-fallback-art" aria-hidden="true"><span>★</span><b>POKÉMON</b><small>COLLECT · TRADE · ENJOY</small></div>
      </article>`;
      dots.innerHTML = '';
      $('promo-prev').hidden = true;
      $('promo-next').hidden = true;
      stopPromoTimer();
      return;
    }
    track.innerHTML = promoBanners.map((banner, index) => {
      const image = safeImage(banner.image_url);
      const title = escapeHtml(banner.title || 'Discover the S.mart collection');
      const subtitle = escapeHtml(banner.subtitle || 'Explore Pokémon collector favourites and handmade accessories.');
      const destination = products.find((product) => String(product.id) === String(banner.destination_product_id));
      const target = destination ? `data-promo-product="${escapeHtml(destination.id)}"` : 'href="#shop"';
      return `<article class="promo-slide" aria-label="Promotion ${index + 1}" ${destination ? `data-promo-slide-product="${escapeHtml(destination.id)}"` : ""}>
        <img src="${image}" alt="${title}" loading="${index === 0 ? 'eager' : 'lazy'}">
        <div class="promo-slide-copy"><span class="promo-kicker">S.MART FEATURED</span>
          <h1>${title}</h1><p>${subtitle}</p>
          <a ${target} class="promo-cta" href="${destination ? '#' : '#shop'}">Shop Now <span>→</span></a>
        </div>
      </article>`;
    }).join('');
    track.querySelectorAll('[data-promo-slide-product]').forEach((slide) => {
      slide.addEventListener('click', (event) => {
        if (event.target.closest('.promo-cta')) return;
        openProductDetails(slide.dataset.promoSlideProduct);
      });
    });
    track.querySelectorAll('[data-promo-product]').forEach((button) => {
      button.addEventListener('click', (event) => {
        event.preventDefault();
        openProductDetails(button.dataset.promoProduct);
      });
    });
    dots.innerHTML = promoBanners.map((banner, index) =>
      `<button type="button" class="promo-dot${index === 0 ? ' active' : ''}" data-promo-dot="${index}" aria-label="Show promotion ${index + 1}" aria-current="${index === 0 ? 'true' : 'false'}"></button>`
    ).join('');
    const hasMultiple = promoBanners.length > 1;
    $('promo-prev').hidden = !hasMultiple;
    $('promo-next').hidden = !hasMultiple;
    dots.hidden = !hasMultiple;
    dots.querySelectorAll('[data-promo-dot]').forEach((button) => {
      button.addEventListener('click', () => {
        setPromoIndex(Number(button.dataset.promoDot));
        startPromoTimer();
      });
    });
    promoIndex = 0;
    setPromoIndex(0);
    startPromoTimer();
  }

  async function loadPromoBanners() {
    if (!client) { renderPromoBanners([]); return; }
    const {data, error} = await client.from('homepage_banners')
      .select('id,title,subtitle,image_url,sort_order,destination_product_id')
      .eq('is_active', true)
      .order('sort_order', {ascending:true})
      .order('created_at', {ascending:true});
    if (error) {
      // The SQL setup is a one-time migration; keep the storefront usable until it is run.
      renderPromoBanners([]);
      return;
    }
    renderPromoBanners(data || []);
  }

  $('promo-prev')?.addEventListener('click', () => {
    setPromoIndex(promoIndex - 1);
    startPromoTimer();
  });
  $('promo-next')?.addEventListener('click', () => {
    setPromoIndex(promoIndex + 1);
    startPromoTimer();
  });
  $('promo-carousel')?.addEventListener('mouseenter', stopPromoTimer);
  $('promo-carousel')?.addEventListener('mouseleave', startPromoTimer);
  $('promo-carousel')?.addEventListener('focusin', stopPromoTimer);
  $('promo-carousel')?.addEventListener('focusout', startPromoTimer);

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
      .select('id,slug,name,category,price,unit,image_url,gallery_urls,description,auth,sort_order,is_active,stock_status')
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
      cartList.innerHTML = '<p class="empty-state" style="margin:0;">No products added yet. Choose a product above.</p><p class="empty-cart-help">To add the product selected above to your order, please click the <strong>“Add Product”</strong> button first.</p>';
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

  function openProductDetails(productId) {
    const product = products.find((item) => String(item.id) === String(productId));
    if (!product) return;
    const dialog = $('product-detail-dialog');
    const host = $('product-detail-content');
    if (!dialog || !host) return;
    const images = [...new Set([product.image_url, ...(Array.isArray(product.gallery_urls) ? product.gallery_urls : [])].filter(Boolean))];
    const safeImages = images.length ? images : ['assets/image-placeholder.svg'];
    host.innerHTML = `
      <div class="detail-layout">
        <div class="detail-gallery">
          <div class="detail-main-image"><img id="detail-main-image" src="${escapeHtml(safeImage(safeImages[0]))}" alt="${escapeHtml(product.name)}"></div>
          <div class="detail-thumbnails">${safeImages.map((src,index)=>`<button type="button" class="detail-thumb${index===0?' active':''}" data-detail-image="${index}" aria-label="View image ${index+1}"><img src="${escapeHtml(safeImage(src))}" alt=""></button>`).join('')}</div>
        </div>
        <div class="detail-info">
          <span class="tag">${escapeHtml(product.category || 'S.mart collection')}</span>
          <h2 id="detail-product-name">${escapeHtml(product.name)}</h2>
          <div class="detail-price">${money(product.price)}</div>
          <span class="stock-badge ${product.stock_status === 'Out of Stock' ? 'stock-out' : product.stock_status === 'Low Stock' ? 'stock-low' : 'stock-in'}">${product.stock_status === 'Out of Stock' ? 'OUT OF STOCK' : product.stock_status === 'Low Stock' ? 'LOW STOCK' : 'IN STOCK'}</span>
          <h3>Product details</h3><p>${escapeHtml(product.description || 'Please contact the store for more details.')}</p>
          <div class="detail-auth">${escapeHtml(product.auth || 'Please check item details with the store.')}</div>
          <button type="button" class="product-cart detail-cart" data-detail-cart="${escapeHtml(product.id)}" ${product.stock_status === 'Out of Stock' ? 'disabled' : ''}>Add to Shopping Cart</button>
          <button type="button" class="product-order detail-order" data-detail-order="${escapeHtml(product.id)}" ${product.stock_status === 'Out of Stock' ? 'disabled' : ''}>${product.stock_status === 'Out of Stock' ? 'Out of stock' : 'Add to order request'}</button>
        </div>
      </div>`;
    host.querySelectorAll('[data-detail-image]').forEach((button) => button.addEventListener('click', () => {
      $('detail-main-image').src = safeImage(safeImages[Number(button.dataset.detailImage)]);
      host.querySelectorAll('.detail-thumb').forEach((thumb) => thumb.classList.toggle('active', thumb === button));
    }));
    host.querySelector('[data-detail-cart]')?.addEventListener('click',()=>addToShopCart(product.id));
    host.querySelector('[data-detail-order]')?.addEventListener('click', () => {
      if (product.stock_status === 'Out of Stock') return;
      if (productSelect) productSelect.value = product.id;
      addProductToCart(product.id, 1);
      dialog.close();
      $('place-order')?.scrollIntoView({behavior:'smooth', block:'start'});
    });
    if (!dialog.open) dialog.showModal();
  }

  $('detail-close')?.addEventListener('click', () => $('product-detail-dialog')?.close());
  $('product-detail-dialog')?.addEventListener('click', (event) => {
    if (event.target === $('product-detail-dialog')) $('product-detail-dialog').close();
  });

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
          <div class="product-label-row"><span class="tag">${escapeHtml(p.category)}</span><span class="stock-badge ${p.stock_status === 'Out of Stock' ? 'stock-out' : p.stock_status === 'Low Stock' ? 'stock-low' : 'stock-in'}">${p.stock_status === 'Out of Stock' ? 'OUT OF STOCK' : p.stock_status === 'Low Stock' ? 'LOW STOCK' : 'IN STOCK'}</span></div>
          <h3>${escapeHtml(p.name)}</h3>
          <p class="description">${escapeHtml(p.description || '')}</p>
          <div class="price-row"><div><div class="price">${money(p.price)}</div><div class="unit">${escapeHtml(p.unit || 'Fixed selling price')}</div></div><span class="free">LISTED PRICE</span></div>
          <div class="auth">ⓘ ${escapeHtml(p.auth || 'Please check item details with the store.')}</div>
          <div class="product-actions"><button type="button" class="product-cart" data-shop-cart="${escapeHtml(p.id)}" ${p.stock_status === 'Out of Stock' ? 'disabled' : ''}>${p.stock_status === 'Out of Stock' ? 'Out of stock' : 'Add to Shopping Cart'}</button><button type="button" class="product-order" data-order-product="${escapeHtml(p.id)}" ${p.stock_status === 'Out of Stock' ? 'disabled' : ''}>${p.stock_status === 'Out of Stock' ? 'Out of stock' : 'Add to order request'}</button></div>
        </div>
      </article>`).join('');

    grid.querySelectorAll('.product').forEach((card) => {
      card.tabIndex = 0;
      card.setAttribute('role', 'button');
      card.setAttribute('aria-label', 'View product details');
      card.addEventListener('click', (event) => {
        if (event.target.closest('button, a')) return;
        const orderButton = card.querySelector('[data-order-product]');
        if (orderButton) openProductDetails(orderButton.dataset.orderProduct);
      });
      card.addEventListener('keydown', (event) => {
        if ((event.key === 'Enter' || event.key === ' ') && !event.target.closest('button')) {
          event.preventDefault();
          const orderButton = card.querySelector('[data-order-product]');
          if (orderButton) openProductDetails(orderButton.dataset.orderProduct);
        }
      });
    });
    grid.querySelectorAll('[data-shop-cart]').forEach(button=>button.addEventListener('click',()=>addToShopCart(button.dataset.shopCart)));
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


  function persistShopCart(){ try{localStorage.setItem('smart-shopping-cart',JSON.stringify(shopCart));}catch{} }
  function renderShopCart(){
    const host=$('shopping-cart-items'); if(!host)return;
    const count=shopCart.reduce((n,x)=>n+x.quantity,0); if($('shopping-cart-count'))$('shopping-cart-count').textContent=String(count);
    if(!shopCart.length){host.innerHTML='<p class="empty-state">Your shopping cart is empty.</p>'; $('shopping-cart-total').textContent=money(0); return;}
    host.innerHTML=shopCart.map(item=>`<div class="shop-cart-row"><img src="${escapeHtml(safeImage(item.image_url))}" alt=""><div><b>${escapeHtml(item.name)}</b><small>${money(item.price)} each</small><div class="shop-cart-qty"><button data-shop-minus="${escapeHtml(item.product_id)}">−</button><span>${item.quantity}</span><button data-shop-plus="${escapeHtml(item.product_id)}">+</button></div></div><button class="remove-shop-cart" data-shop-remove="${escapeHtml(item.product_id)}">Remove</button></div>`).join('');
    const total=shopCart.reduce((n,x)=>n+x.price*x.quantity,0); $('shopping-cart-total').textContent=money(total);
    host.querySelectorAll('[data-shop-minus]').forEach(b=>b.onclick=()=>changeShopCart(b.dataset.shopMinus,-1));
    host.querySelectorAll('[data-shop-plus]').forEach(b=>b.onclick=()=>changeShopCart(b.dataset.shopPlus,1));
    host.querySelectorAll('[data-shop-remove]').forEach(b=>b.onclick=()=>{shopCart=shopCart.filter(x=>String(x.product_id)!==String(b.dataset.shopRemove));persistShopCart();renderShopCart();});
  }
  function addToShopCart(id){const p=products.find(x=>String(x.id)===String(id));if(!p||p.stock_status==='Out of Stock')return;const old=shopCart.find(x=>String(x.product_id)===String(id));if(old){if(old.quantity<20)old.quantity++;}else{shopCart.push({product_id:p.id,name:p.name,price:Number(p.price),quantity:1,image_url:p.image_url||''});}persistShopCart();renderShopCart();if($('shopping-cart-dialog')&&!$('shopping-cart-dialog').open)$('shopping-cart-dialog').showModal();}
  function changeShopCart(id,d){const x=shopCart.find(y=>String(y.product_id)===String(id));if(!x)return;x.quantity=Math.max(1,Math.min(20,x.quantity+d));persistShopCart();renderShopCart();}
  $('open-shopping-cart')?.addEventListener('click',()=>{$('shopping-cart-dialog')?.showModal();renderShopCart();});
  $('cart-close')?.addEventListener('click',()=>$('shopping-cart-dialog')?.close());
  $('cart-order-now')?.addEventListener('click',()=>{
    if(!shopCart.length)return;
    if(!customerSession){$('shopping-cart-dialog')?.close();$('customer-auth-dialog')?.showModal();$('customer-auth-message').textContent='Please log in to your S.mart account before placing an order.';return;}
    cartItems=[];shopCart.forEach(x=>{const p=products.find(y=>String(y.id)===String(x.product_id));if(p&&p.stock_status!=='Out of Stock')cartItems.push({product_id:p.id,slug:p.slug||'',name:p.name,quantity:x.quantity,unit_price:Number(p.price)});});
    applyCustomerProfileToOrderForm(customerSession.user);
    $('public-order-form').elements.customer_name.focus();
    renderOrderCart();$('shopping-cart-dialog')?.close();$('place-order')?.scrollIntoView({behavior:'smooth'});
    const builder=$('.multi-order-builder');if(builder)builder.hidden=true;
  });
  $('open-auth')?.addEventListener('click',()=>{$('customer-auth-dialog')?.showModal();});
  $('auth-close')?.addEventListener('click',()=> $('customer-auth-dialog')?.close());
  $('customer-show-signup')?.addEventListener('click',()=>{$('customer-signup-form').hidden=false;$('customer-login-form').hidden=true;$('customer-auth-message').textContent='';});
  $('customer-show-login')?.addEventListener('click',()=>{$('customer-signup-form').hidden=true;$('customer-login-form').hidden=false;$('customer-auth-message').textContent='';});
  $('customer-signup-form')?.addEventListener('submit',async e=>{e.preventDefault();if(!client){$('customer-auth-message').textContent='Sign-in service is not configured.';return;}
    const email=$('customer-signup-email').value.trim().toLowerCase();const password=$('customer-signup-password').value;
    const profile={
      full_name:$('customer-full-name').value.trim(),
      class_name:$('customer-class').value.trim(),
      whatsapp:$('customer-phone').value.trim(),
      division:$('customer-division').value,
      district:$('customer-district').value.trim(),
      upazila:$('customer-upazila').value.trim(),
      delivery_area:$('customer-area').value.trim()
    };
    if(!profile.full_name||!profile.class_name||!profile.whatsapp||!profile.division||!profile.district||!profile.upazila||!profile.delivery_area){$('customer-auth-message').textContent='Please complete every profile and delivery-location field.';return;}
    $('customer-auth-message').textContent='Creating your account…';
    const {data,error}=await client.auth.signUp({email,password,options:{data:profile}});
    if(error){$('customer-auth-message').textContent=error.message;return;}
    if(data.session){customerSession={user:data.user};applyCustomerProfileToOrderForm(data.user);updateCustomerHeader();$('customer-auth-dialog')?.close();$('customer-auth-message').textContent='Account created successfully.';}
    else {$('customer-auth-message').textContent='Account created. Email confirmation is enabled in Supabase; turn it off in Authentication settings if you want password-only signup without email verification.';}
  });
  $('customer-login-form')?.addEventListener('submit',async e=>{e.preventDefault();if(!client){$('customer-auth-message').textContent='Sign-in service is not configured.';return;}
    $('customer-auth-message').textContent='Signing in…';const {data,error}=await client.auth.signInWithPassword({email:$('customer-login-email').value.trim().toLowerCase(),password:$('customer-login-password').value});
    if(error){$('customer-auth-message').textContent=error.message;return;}customerSession=data.session?{user:data.user}:null;if(data.user)applyCustomerProfileToOrderForm(data.user);updateCustomerHeader();$('customer-auth-dialog')?.close();
  });
  $('customer-forgot-password')?.addEventListener('click',async()=>{if(!client)return;const email=$('customer-login-email').value.trim().toLowerCase();if(!email){$('customer-auth-message').textContent='Enter your email address first.';return;}
    const {error}=await client.auth.resetPasswordForEmail(email,{redirectTo:window.location.origin+window.location.pathname});$('customer-auth-message').textContent=error?error.message:'If an account exists, a password reset link has been sent.';
  });
  function applyCustomerProfileToOrderForm(user){
    const profile=user?.user_metadata||{};const form=$('public-order-form');if(!form)return;
    const set=(name,value)=>{const field=form.elements.namedItem(name);if(field&&value&&!field.value)field.value=value;};
    set('customer_name',profile.full_name);set('class_name',profile.class_name);set('contact',profile.whatsapp);set('email',user.email);
    set('division',profile.division);set('district',profile.district);set('upazila',profile.upazila);set('delivery_area',profile.delivery_area);
  }
  function updateCustomerHeader(){if(!client)return;client.auth.getSession().then(({data})=>{customerSession=data.session?{user:data.session.user}:null;if(customerSession)applyCustomerProfileToOrderForm(customerSession.user);if($('signed-in-email')){$('signed-in-email').textContent=customerSession?.user?.email||'';$('signed-in-email').hidden=!customerSession;}if($('open-auth'))$('open-auth').hidden=!!customerSession;if($('sign-out-customer'))$('sign-out-customer').hidden=!customerSession;});}
  $('sign-out-customer')?.addEventListener('click',async()=>{await client?.auth.signOut();customerSession=null;updateCustomerHeader();});
  client?.auth.onAuthStateChange((_event,session)=>{customerSession=session?{user:session.user}:null;updateCustomerHeader();});
  renderShopCart();updateCustomerHeader();

  async function submitOrder(event) {
    event.preventDefault();
    if (!storeOrdersAllowed) { orderMessage.textContent = 'The store is not accepting order requests right now. Please check the store status and try again later.'; return; }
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
    if (!cartItems.length) { orderMessage.textContent = 'Please add at least one product to your order.'; return; }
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
      shopCart = []; persistShopCart(); renderShopCart();
      const orderBuilder = $('.multi-order-builder'); if (orderBuilder) orderBuilder.hidden = false;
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

  search?.addEventListener('input', () => {
    const headerSearch = $('header-search');
    if (headerSearch) headerSearch.value = search.value;
    renderProducts();
  });
  $('header-search')?.addEventListener('input', (event) => {
    if (search) search.value = event.currentTarget.value;
    renderProducts();
  });
  $('header-search-form')?.addEventListener('submit', (event) => {
    event.preventDefault();
    if (search) search.value = $('header-search')?.value || '';
    renderProducts();
    $('shop')?.scrollIntoView({behavior:'smooth', block:'start'});
  });
  productSelect?.addEventListener('change', updateOrderTotal);
  qtyInput?.addEventListener('input', updateOrderTotal);
  addItemButton?.addEventListener('click', () => {
    addProductToCart(productSelect?.value, Number(qtyInput?.value || 1));
  });
  $('public-order-form')?.addEventListener('submit', submitOrder);

  async function loadPublicStoreManagement() {
    if (!client) return;
    const {data, error} = await client.from('store_management_items').select('id,item_type,title,body,status_value,product_id,is_active,sort_order').eq('is_active',true).order('sort_order',{ascending:true});
    if (error || !Array.isArray(data)) return;
    const rows = data; const wrap = $('store-management-public');
    const notices = rows.filter((row) => row.item_type === 'notice');
    const faqs = rows.filter((row) => row.item_type === 'faq');
    const status = rows.find((row) => row.item_type === 'status');
    const featured = rows.filter((row) => row.item_type === 'featured').map((row) => products.find((product) => String(product.id) === String(row.product_id))).filter(Boolean);
    const noticeHost = $('public-notice-list');
    if (notices.length && noticeHost) { $('public-notices').hidden = false; noticeHost.innerHTML = notices.map((row) => `<article class="public-management-item"><strong>${escapeHtml(row.title)}</strong><p>${escapeHtml(row.body)}</p></article>`).join(''); }
    const faqHost = $('public-faq-list');
    if (faqs.length && faqHost) { $('public-faq').hidden = false; faqHost.innerHTML = faqs.map((row) => `<details><summary>${escapeHtml(row.title)}</summary><p>${escapeHtml(row.body)}</p></details>`).join(''); }
    const statusHost = $('public-store-status');
    if (status && statusHost) { statusHost.hidden = false; statusHost.innerHTML = `<strong>${escapeHtml(status.status_value || 'Open')}</strong>${status.body ? `<span>${escapeHtml(status.body)}</span>` : ''}`; statusHost.dataset.closed = status.status_value === 'Open' ? 'false' : 'true'; storeOrdersAllowed = status.status_value === 'Open'; const submit = $('order-submit'); if (submit && !storeOrdersAllowed) submit.disabled = true; const statusNotice = $('order-message'); if (statusNotice && !storeOrdersAllowed) statusNotice.textContent = 'The store is currently not accepting order requests.'; }
    const featuredHost = $('public-featured-list');
    if (featured.length && featuredHost) { $('public-featured').hidden = false; featuredHost.innerHTML = featured.map((product) => `<button type="button" class="featured-product" data-featured-product="${escapeHtml(product.id)}"><img src="${safeImage(product.image_url)}" alt=""><span>${escapeHtml(product.name)}</span><b>${money(product.price)}</b></button>`).join(''); featuredHost.querySelectorAll('[data-featured-product]').forEach((button) => button.addEventListener('click', () => openProductDetails(button.dataset.featuredProduct))); }
    if (wrap && (notices.length || faqs.length || status || featured.length)) wrap.hidden = false;
  }

  async function init() {
    await loadSettings();
    await loadProducts();
    await loadCategories();
    await loadPromoBanners();
    await loadPublicStoreManagement();
    const requestedProductId = new URLSearchParams(location.search).get('product');
    if (requestedProductId) {
      setTimeout(() => openProductDetails(requestedProductId), 250);
    }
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
