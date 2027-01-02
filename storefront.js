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
  let shopCart = [];
  let customerSession = null;
  let pendingCheckout = false;
  let currentPaymentMethod = 'prepaid_bkash';
  try { shopCart = JSON.parse(localStorage.getItem('smart-shopping-cart') || '[]'); if (!Array.isArray(shopCart)) shopCart = []; } catch { shopCart = []; }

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
    const standard = ['Individual Cards', 'Booster Packs', 'Card Collection', 'Handmade Products'];
    const databaseNames = !error && Array.isArray(data) ? data.map(row => row.name).filter(Boolean) : [];
    const productNames = products.map(product => product.category).filter(Boolean);
    categoryNames = [...new Set([...standard, ...databaseNames, ...productNames])];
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
    currentPaymentMethod = settings.payment_method === 'cod' ? 'cod' : 'prepaid_bkash';

    const phone = String(settings.whatsapp_number || '').replace(/[^0-9]/g, '');
    window.S_MART_WHATSAPP_NUMBER = phone;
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
    promoTimer = window.setInterval(() => setPromoIndex(promoIndex + 1), 3000);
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
      .select('id,slug,name,category,price,unit,image_url,description,auth,sort_order,is_active,stock_status,created_at')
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

  function openProductDetails(productId) {
    const product = products.find((item) => String(item.id) === String(productId));
    if (!product) return;
    const dialog = $('product-detail-dialog');
    const host = $('product-detail-content');
    if (!dialog || !host) return;
    rememberRecentlyViewed(product.id);
    const image = safeImage(product.image_url);
    const isSaved = getWishlist().some(id => String(id) === String(product.id));
    const paymentLabel = currentPaymentMethod === 'cod' ? 'Cash on Delivery' : 'Prepaid via bKash';
    const related = products.filter(p => String(p.id) !== String(product.id) && p.category && p.category === product.category).slice(0,4);
    const fallbackRelated = related.length ? related : products.filter(p => String(p.id) !== String(product.id)).slice(0,4);
    host.innerHTML = `
      <div class="detail-layout">
        <div class="detail-gallery">
          <div class="detail-main-image"><img id="detail-main-image" src="${escapeHtml(image)}" alt="${escapeHtml(product.name)}" title="Click to view full image"></div>
          <p class="image-zoom-hint">Click the image to view it larger. Hover to zoom.</p>
        </div>
        <div class="detail-info">
          <span class="tag">${escapeHtml(product.category || 'S.mart collection')}</span>
          <h2 id="detail-product-name">${escapeHtml(product.name)}</h2>
          <div class="detail-price">${money(product.price)}</div>
          <span class="payment-method-badge ${currentPaymentMethod === 'cod' ? 'payment-cod' : 'payment-prepaid'}">${paymentLabel}</span>
          <span class="stock-badge ${product.stock_status === 'Out of Stock' ? 'stock-out' : product.stock_status === 'Low Stock' ? 'stock-low' : 'stock-in'}">${product.stock_status === 'Out of Stock' ? 'OUT OF STOCK' : product.stock_status === 'Low Stock' ? 'LOW STOCK' : 'IN STOCK'}</span>
          <div class="detail-rating-summary" id="detail-rating-summary">Loading customer ratings…</div>
          <h3>Product details</h3><p>${escapeHtml(product.description || 'Please contact the store for more details.')}</p>
          <div class="detail-auth">${escapeHtml(product.auth || 'Please check item details with the store.')}</div>
          <div class="detail-feature-actions">
            <button type="button" class="wishlist-toggle ${isSaved?'is-saved':''}" data-detail-wishlist="${escapeHtml(product.id)}" aria-pressed="${isSaved}">${isSaved?'♥ Saved to Wishlist':'♡ Add to Wishlist'}</button>
            <button type="button" class="share-product-button" data-share-product="${escapeHtml(product.id)}">↗ Share Product</button>
          </div>
          <button type="button" class="product-cart detail-cart" data-detail-cart="${escapeHtml(product.id)}" ${product.stock_status === 'Out of Stock' ? 'disabled' : ''}>${product.stock_status === 'Out of Stock' ? 'Out of stock' : 'Add to Cart'}</button>
        </div>
      </div>
      <section class="detail-recommendations" ${fallbackRelated.length?'':'hidden'}><div class="detail-subhead"><h3>Recommended Products</h3><span>Similar picks from S.mart</span></div><div class="feature-product-grid">${fallbackRelated.map(p=>miniProductCard(p,'recommended')).join('')}</div></section>
      <section class="product-reviews" id="product-reviews"><div class="detail-subhead"><h3>Customer Ratings & Reviews</h3><span>Ratings from S.mart customers</span></div><div id="product-review-list">Loading reviews…</div><div id="product-review-form-wrap" class="review-form-wrap"></div></section>`;
    host.querySelector('#detail-main-image')?.addEventListener('click', () => openImageZoom(image, product.name));
    host.querySelector('[data-detail-cart]')?.addEventListener('click',()=>addToShopCart(product.id));
    host.querySelector('[data-detail-wishlist]')?.addEventListener('click',()=>toggleWishlist(product.id));
    host.querySelector('[data-share-product]')?.addEventListener('click',()=>shareProduct(product.id));
    host.querySelectorAll('[data-mini-view]').forEach(b=>b.addEventListener('click',()=>openProductDetails(b.dataset.miniView)));
    if (!dialog.open) dialog.showModal();
    loadProductReviews(product);
  }

  function openImageZoom(src, name) {
    const dialog=$('product-image-zoom'), img=$('zoomed-product-image');
    if(!dialog||!img)return; img.src=src; img.alt=name||'Product image'; if(!dialog.open)dialog.showModal();
  }
  $('image-zoom-close')?.addEventListener('click',()=>$('product-image-zoom')?.close());
  $('product-image-zoom')?.addEventListener('click',e=>{if(e.target===$('product-image-zoom'))$('product-image-zoom').close();});

  $('detail-close')?.addEventListener('click', () => $('product-detail-dialog')?.close());
  $('product-detail-dialog')?.addEventListener('click', (event) => {
    if (event.target === $('product-detail-dialog')) $('product-detail-dialog').close();
  });

  function getWishlist(){try{const ids=JSON.parse(localStorage.getItem('smart-wishlist')||'[]');return Array.isArray(ids)?ids:[];}catch{return [];}}
  function saveWishlist(ids){try{localStorage.setItem('smart-wishlist',JSON.stringify(ids));}catch{}}
  function toggleWishlist(id){let ids=getWishlist();const exists=ids.some(x=>String(x)===String(id));ids=exists?ids.filter(x=>String(x)!==String(id)):[String(id),...ids];saveWishlist(ids);renderWishlist();renderProducts();const detail=$('product-detail-content')?.querySelector('[data-detail-wishlist]');if(detail&&String(detail.dataset.detailWishlist)===String(id)){detail.classList.toggle('is-saved',!exists);detail.setAttribute('aria-pressed',String(!exists));detail.textContent=exists?'♡ Add to Wishlist':'♥ Saved to Wishlist';}}
  function miniProductCard(p,kind='mini'){
    const saved=getWishlist().some(id=>String(id)===String(p.id));
    return `<article class="feature-product-card"><button type="button" class="mini-product-open" data-mini-view="${escapeHtml(p.id)}"><img src="${escapeHtml(safeImage(p.image_url))}" alt="${escapeHtml(p.name)}" loading="lazy"><span class="mini-product-name">${escapeHtml(p.name)}</span><strong>${money(p.price)}</strong></button><button type="button" class="wishlist-toggle mini-wishlist ${saved?'is-saved':''}" data-wishlist-toggle="${escapeHtml(p.id)}" aria-label="${saved?'Remove from':'Add to'} wishlist" aria-pressed="${saved}">${saved?'♥':'♡'}</button></article>`;
  }
  function bindMiniCards(host){host.querySelectorAll('[data-mini-view]').forEach(b=>b.addEventListener('click',()=>openProductDetails(b.dataset.miniView)));host.querySelectorAll('[data-wishlist-toggle]').forEach(b=>b.addEventListener('click',()=>toggleWishlist(b.dataset.wishlistToggle)));}
  function renderWishlist(){const section=$('wishlist-section'),host=$('wishlist-products');if(!section||!host)return;const ids=getWishlist();const rows=ids.map(id=>products.find(p=>String(p.id)===String(id))).filter(Boolean);section.hidden=!rows.length;host.innerHTML=rows.map(p=>miniProductCard(p,'wishlist')).join('');const count=$('wishlist-count');if(count)count.textContent=String(rows.length);bindMiniCards(host);}
  function renderRecentlyAdded(){const section=$('recently-added-section'),host=$('recently-added-products');if(!section||!host)return;const rows=[...products].sort((a,b)=>new Date(b.created_at||0)-new Date(a.created_at||0)).slice(0,6);section.hidden=!rows.length;host.innerHTML=rows.map(p=>miniProductCard(p,'new')).join('');bindMiniCards(host);}
  function updateSearchSuggestions(){const list=$('product-search-suggestions');if(!list)return;const q=String($('header-search')?.value||search?.value||'').trim().toLowerCase();const matches=products.filter(p=>!q||String(p.name||'').toLowerCase().includes(q)||String(p.category||'').toLowerCase().includes(q)).slice(0,8);list.innerHTML=matches.map(p=>`<option value="${escapeHtml(p.name)}">${escapeHtml(p.category||'')}</option>`).join('');}
  $('open-wishlist')?.addEventListener('click',()=>{$('wishlist-section')?.scrollIntoView({behavior:'smooth',block:'start'});});
  async function shareProduct(id){const p=products.find(x=>String(x.id)===String(id));if(!p)return;const url=new URL(window.location.href);url.search='';url.searchParams.set('product',String(p.id));const payload={title:p.name,text:`Check out ${p.name} at S.mart`,url:url.toString()};try{if(navigator.share)await navigator.share(payload);else if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(payload.url);alert('Product link copied.');}else{window.prompt('Copy this product link:',payload.url);}}catch(e){if(e?.name!=='AbortError')alert('Could not share this product link.');}}

  function renderProducts() {
    if (!grid) return;
    const q = String(search?.value || '').trim().toLowerCase();
    const shown = products.filter((p) => {
      const categoryMatch = activeCategory === 'All' || p.category === activeCategory;
      const text = `${p.name || ''} ${p.category || ''} ${p.description || ''}`.toLowerCase();
      return categoryMatch && text.includes(q);
    });
    if (count) count.textContent = `${shown.length} ITEMS`;
    if (!shown.length) { grid.innerHTML = '<p class="empty-state">No products found. Try another search or category.</p>'; return; }
    grid.innerHTML = shown.map((p) => {
      const saved=getWishlist().some(id=>String(id)===String(p.id));
      return `<article class="product">
        <div class="product-image"><img src="${escapeHtml(safeImage(p.image_url))}" alt="${escapeHtml(p.name)}" loading="lazy" onerror="this.onerror=null;this.src='assets/image-placeholder.svg'"><button type="button" class="wishlist-toggle card-wishlist ${saved?'is-saved':''}" data-wishlist-toggle="${escapeHtml(p.id)}" aria-label="${saved?'Remove from':'Add to'} wishlist" aria-pressed="${saved}">${saved?'♥':'♡'}</button></div>
        <div class="product-info">
          <div class="product-label-row"><span class="tag">${escapeHtml(p.category)}</span><span class="stock-badge ${p.stock_status === 'Out of Stock' ? 'stock-out' : p.stock_status === 'Low Stock' ? 'stock-low' : 'stock-in'}">${p.stock_status === 'Out of Stock' ? 'OUT OF STOCK' : p.stock_status === 'Low Stock' ? 'LOW STOCK' : 'IN STOCK'}</span></div>
          <h3>${escapeHtml(p.name)}</h3>
          <div class="card-rating" data-card-rating="${escapeHtml(p.id)}">Customer rating</div>
          <p class="description">${escapeHtml(p.description || '')}</p>
          <div class="price-row"><div><div class="price">${money(p.price)}</div><div class="unit">${escapeHtml(p.unit || 'Fixed selling price')}</div></div><span class="free">LISTED PRICE</span></div>
          <span class="payment-method-badge ${currentPaymentMethod === 'cod' ? 'payment-cod' : 'payment-prepaid'}">${currentPaymentMethod === 'cod' ? 'Cash on Delivery' : 'Prepaid via bKash'}</span>
          <div class="auth">ⓘ ${escapeHtml(p.auth || 'Please check item details with the store.')}</div>
          <div class="product-actions"><button type="button" class="product-cart" data-shop-cart="${escapeHtml(p.id)}" ${p.stock_status === 'Out of Stock' ? 'disabled' : ''}>${p.stock_status === 'Out of Stock' ? 'Out of stock' : 'Add to Cart'}</button></div>
        </div></article>`;
    }).join('');
    grid.querySelectorAll('.product').forEach(card=>{card.tabIndex=0;card.setAttribute('role','button');card.setAttribute('aria-label','View product details');card.addEventListener('click',event=>{if(event.target.closest('button,a'))return;const b=card.querySelector('[data-shop-cart]');if(b)openProductDetails(b.dataset.shopCart);});card.addEventListener('keydown',event=>{if((event.key==='Enter'||event.key===' ')&&!event.target.closest('button')){event.preventDefault();const b=card.querySelector('[data-shop-cart]');if(b)openProductDetails(b.dataset.shopCart);}});});
    grid.querySelectorAll('[data-shop-cart]').forEach(button=>button.addEventListener('click',()=>addToShopCart(button.dataset.shopCart)));
    grid.querySelectorAll('[data-wishlist-toggle]').forEach(button=>button.addEventListener('click',()=>toggleWishlist(button.dataset.wishlistToggle)));
    loadCardRatings(shown);
  }

  async function loadCardRatings(rows){if(!client||!rows.length)return;const ids=rows.map(p=>p.id);const {data,error}=await client.from('product_reviews').select('product_id,rating').in('product_id',ids).eq('status','approved');if(error)return;const grouped={};(data||[]).forEach(r=>{const k=String(r.product_id);(grouped[k] ||= []).push(Number(r.rating));});rows.forEach(p=>{const a=grouped[String(p.id)]||[];const node=grid.querySelector(`[data-card-rating="${CSS.escape(String(p.id))}"]`);if(node)node.innerHTML=a.length?`<span class="stars">★★★★★</span> ${ (a.reduce((x,y)=>x+y,0)/a.length).toFixed(1)} (${a.length})`:'<span class="stars muted-stars">☆☆☆☆☆</span> No ratings yet';});}

  async function loadProductReviews(product){const list=$('product-review-list'),wrap=$('product-review-form-wrap'),summary=$('detail-rating-summary');if(!list||!wrap||!summary)return;if(!client){list.textContent='Customer ratings will appear after the reviews database setup.';wrap.innerHTML='';summary.textContent='Ratings setup required';return;}list.textContent='Loading reviews…';const {data,error}=await client.from('product_reviews').select('id,user_id,rating,review,created_at,status').eq('product_id',product.id).eq('status','approved').order('created_at',{ascending:false}).limit(30);if(error){list.textContent='Ratings are temporarily unavailable. Please run the S.mart customer reviews SQL setup.';wrap.innerHTML='';summary.textContent='Ratings setup required';return;}const rows=data||[];const avg=rows.length?rows.reduce((s,r)=>s+Number(r.rating),0)/rows.length:0;summary.innerHTML=rows.length?`<span class="stars">★★★★★</span> <strong>${avg.toFixed(1)}/5</strong> · ${rows.length} review(s)`:'<span class="stars muted-stars">☆☆☆☆☆</span> No ratings yet';list.innerHTML=rows.length?rows.map(r=>`<article class="customer-review"><div class="review-stars">${'★'.repeat(Number(r.rating))}${'☆'.repeat(5-Number(r.rating))}</div><p>${escapeHtml(r.review||'')}</p><small>Verified purchase · ${new Date(r.created_at).toLocaleDateString()}</small></article>`).join(''):'<p class="empty-state">No approved reviews yet. Be the first to rate this product after a completed purchase.</p>';
    if(!customerSession?.user){wrap.innerHTML='<p class="review-gate">Sign in and complete a purchase to leave a rating or review.</p>';return;}
    const {data:own}=await client.from('product_reviews').select('id,status').eq('product_id',product.id).eq('user_id',customerSession.user.id).limit(1);
    if(own?.length){wrap.innerHTML=`<p class="review-gate">You have already submitted a review for this product. Status: <strong>${escapeHtml(own[0].status)}</strong>.</p>`;return;}
    const {data:orders}=await client.from('orders').select('items,status').eq('email',customerSession.user.email).eq('status','Completed');
    const eligible=(orders||[]).some(o=>Array.isArray(o.items)&&o.items.some(item=>String(item.product_id)===String(product.id)));
    if(!eligible){wrap.innerHTML='<p class="review-gate">Only customers with a completed order containing this product can submit a verified review.</p>';return;}
    wrap.innerHTML=`<form id="customer-review-form" class="customer-review-form"><strong>Rate this product</strong><div class="rating-picker" role="radiogroup" aria-label="Choose a rating">${[1,2,3,4,5].map(n=>`<button type="button" data-rating="${n}" aria-label="${n} star${n>1?'s':''}" aria-pressed="false">☆</button>`).join('')}</div><label for="customer-review-text">Your review (optional)</label><textarea id="customer-review-text" maxlength="800" rows="3" placeholder="Share your experience with this product…"></textarea><button class="primary" type="submit" id="submit-customer-review">Submit review</button><p class="review-form-message" id="review-form-message" aria-live="polite"></p></form>`;
    let rating=0;wrap.querySelectorAll('[data-rating]').forEach(b=>b.addEventListener('click',()=>{rating=Number(b.dataset.rating);wrap.querySelectorAll('[data-rating]').forEach(x=>{const active=Number(x.dataset.rating)<=rating;x.textContent=active?'★':'☆';x.setAttribute('aria-pressed',String(Number(x.dataset.rating)===rating));});}));
    $('customer-review-form')?.addEventListener('submit',async e=>{e.preventDefault();const button=$('submit-customer-review'),msg=$('review-form-message');if(!rating){msg.textContent='Please choose a star rating.';return;}button.disabled=true;msg.textContent='Submitting for review…';const {error:insertError}=await client.from('product_reviews').insert({product_id:product.id,user_id:customerSession.user.id,rating,review:$('customer-review-text').value.trim(),status:'pending'});if(insertError){msg.textContent='Could not submit. Make sure your completed order is eligible and the review SQL is installed.';button.disabled=false;return;}msg.textContent='Thanks! Your review was submitted and is awaiting store approval.';wrap.innerHTML='<p class="review-gate">Thanks! Your review is awaiting store approval.</p>';});
  }

  function rememberRecentlyViewed(id) {
    try { const ids=JSON.parse(localStorage.getItem('smart-recently-viewed')||'[]'); const next=[String(id),...ids.filter(x=>String(x)!==String(id))].slice(0,8); localStorage.setItem('smart-recently-viewed',JSON.stringify(next)); } catch {}
    renderRecentlyViewed();
  }
  function renderRecentlyViewed() {
    const section=$('recently-viewed-section'),host=$('recently-viewed-products'); if(!section||!host)return;
    let ids=[];try{ids=JSON.parse(localStorage.getItem('smart-recently-viewed')||'[]');}catch{}
    const rows=ids.map(id=>products.find(p=>String(p.id)===String(id))).filter(Boolean);
    section.hidden=!rows.length; host.innerHTML=rows.map(p=>`<article class="recently-viewed-card"><img src="${escapeHtml(safeImage(p.image_url))}" alt="${escapeHtml(p.name)}"><div><b>${escapeHtml(p.name)}</b><strong>${money(p.price)}</strong><button type="button" data-recent-view="${escapeHtml(p.id)}">View product</button></div></article>`).join('');
    host.querySelectorAll('[data-recent-view]').forEach(b=>b.addEventListener('click',()=>openProductDetails(b.dataset.recentView)));
  }
  async function loadPublicNotices() {
    const section=$('notice-board'),host=$('public-notice-list'); if(!section||!host||!client)return;
    const {data,error}=await client.from('store_notices').select('id,title,content,created_at').eq('is_published',true).order('created_at',{ascending:false}).limit(20);
    if(error){section.hidden=true;return;} const rows=data||[];section.hidden=!rows.length;
    host.innerHTML=rows.map(n=>`<article class="public-notice-card"><small>NOTICE${n.created_at?' · '+new Date(n.created_at).toLocaleDateString():''}</small><h3>${escapeHtml(n.title)}</h3><p>${escapeHtml(n.content).replace(/\n/g,'<br>')}</p></article>`).join('');
  }
  function setupCustomerSupport(){const link=$('customer-support-link');if(!link)return;const raw=String(window.S_MART_WHATSAPP_NUMBER||'').replace(/\D/g,'');if(raw.length>=7){const international=raw.startsWith('880')?raw:(raw.startsWith('0')?'88'+raw:raw);link.href=`https://wa.me/${international}`;link.hidden=false;}}

  function persistShopCart(){ try{localStorage.setItem('smart-shopping-cart',JSON.stringify(shopCart));}catch{} }
  function renderShopCart(){
    const host=$('shopping-cart-items'); if(!host)return;
    const count=shopCart.reduce((n,x)=>n+x.quantity,0); if($('shopping-cart-count'))$('shopping-cart-count').textContent=String(count);
    if(!shopCart.length){host.innerHTML='<p class="empty-state">Your shopping cart is empty.</p>'; $('shopping-cart-total').textContent=money(0); if($('cart-order-now'))$('cart-order-now').disabled=true; return;} if($('cart-order-now'))$('cart-order-now').disabled=false;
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
  if(new URLSearchParams(location.search).get('login')==='1')setTimeout(()=>$('customer-auth-dialog')?.showModal(),250);
  $('cart-order-now')?.addEventListener('click',()=>{
    if(!shopCart.length)return;
    if(!customerSession){pendingCheckout=true;$('shopping-cart-dialog')?.close();$('customer-auth-dialog')?.showModal();$('customer-auth-message').textContent='Please log in to your S.mart account before continuing to checkout.';return;}
    $('shopping-cart-dialog')?.close();
    location.href='checkout.html';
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
    if(data.session){customerSession={user:data.user};updateCustomerHeader();$('customer-auth-dialog')?.close();$('customer-auth-message').textContent='Account created successfully.';if(pendingCheckout){pendingCheckout=false;location.href='checkout.html';}}
    else {$('customer-auth-message').textContent='Account created. Email confirmation is enabled in Supabase; turn it off in Authentication settings if you want password-only signup without email verification.';}
  });
  $('customer-login-form')?.addEventListener('submit',async e=>{e.preventDefault();if(!client){$('customer-auth-message').textContent='Sign-in service is not configured.';return;}
    $('customer-auth-message').textContent='Signing in…';const {data,error}=await client.auth.signInWithPassword({email:$('customer-login-email').value.trim().toLowerCase(),password:$('customer-login-password').value});
    if(error){$('customer-auth-message').textContent=error.message;return;}customerSession=data.session?{user:data.user}:null;if(data.user)updateCustomerHeader();$('customer-auth-dialog')?.close();if(pendingCheckout&&customerSession){pendingCheckout=false;location.href='checkout.html';}
  });
  $('customer-forgot-password')?.addEventListener('click',async()=>{if(!client)return;const email=$('customer-login-email').value.trim().toLowerCase();if(!email){$('customer-auth-message').textContent='Enter your email address first.';return;}
    const {error}=await client.auth.resetPasswordForEmail(email,{redirectTo:window.location.origin+window.location.pathname});$('customer-auth-message').textContent=error?error.message:'If an account exists, a password reset link has been sent.';
  });
  function updateCustomerHeader(){if(!client)return;client.auth.getSession().then(({data})=>{customerSession=data.session?{user:data.session.user}:null;if($('signed-in-email')){$('signed-in-email').textContent=customerSession?.user?.email||'';$('signed-in-email').hidden=!customerSession;}if($('open-auth'))$('open-auth').hidden=!!customerSession;if($('sign-out-customer'))$('sign-out-customer').hidden=!customerSession;});}
  $('sign-out-customer')?.addEventListener('click',async()=>{await client?.auth.signOut();customerSession=null;updateCustomerHeader();});
  client?.auth.onAuthStateChange((_event,session)=>{customerSession=session?{user:session.user}:null;updateCustomerHeader();});
  renderShopCart();updateCustomerHeader();

  search?.addEventListener('input', () => {
    const headerSearch = $('header-search');
    if (headerSearch) headerSearch.value = search.value;
    renderProducts();
    updateSearchSuggestions();
  });
  $('header-search')?.addEventListener('input', (event) => {
    if (search) search.value = event.currentTarget.value;
    renderProducts();
    updateSearchSuggestions();
  });
  $('header-search-form')?.addEventListener('submit', (event) => {
    event.preventDefault();
    if (search) search.value = $('header-search')?.value || '';
    renderProducts();
    $('shop')?.scrollIntoView({behavior:'smooth', block:'start'});
  });

  async function init() {
    await loadSettings();
    await loadProducts();
    await loadCategories();
    await loadPromoBanners();
    const requestedProductId = new URLSearchParams(location.search).get('product');
    if (requestedProductId) {
      setTimeout(() => openProductDetails(requestedProductId), 250);
    }
    renderProducts();
    renderShopCart();
    await loadPublicNotices();
    renderRecentlyViewed();
    renderRecentlyAdded();
    renderWishlist();
    updateSearchSuggestions();
    setupCustomerSupport();
  }
  init().catch((error) => {
    showCatalogueNote('Live connection is unavailable in this preview. Showing the included catalogue. ' + (error.message || ''), true);
    renderCategoryFilters();
    renderProducts();
  });
})();
