(async () => {
  const { settings, categories, custom_sections } = await Bardis.initCommon();
  const { esc, waUrl, productCardHtml, observeReveals, renderCustomSections } = Bardis;

  // Hydrate hero & branding dynamically from DB settings
  if (settings.hero_image) {
    document.getElementById('hero-bg').style.backgroundImage = `url('${settings.hero_image}')`;
  }
  document.getElementById('hero-eyebrow').textContent = settings.address || 'سوهاج الجديدة – منطقة المصانع';
  document.getElementById('hero-title').textContent = settings.factory_name_ar || 'مصنع برديس للرخام والجرانيت';
  document.getElementById('hero-tagline').textContent = settings.tagline || 'الفخامة تبدأ من هنا.. جودة تليق باختيارك';
  document.getElementById('hero-subtitle').textContent = settings.hero_subtitle || '';
  document.getElementById('home-about-short').textContent = settings.about_short || '';

  // CTA buttons with live WhatsApp & phone
  const phone1 = settings.phone_1 || '01223393404';
  const wa1 = settings.whatsapp_1 || phone1;
  document.getElementById('home-cta-buttons').innerHTML = `
    <a href="/contact" class="btn btn-gold btn-lg">أرسل استفسارك الآن</a>
    <a href="${esc(waUrl(wa1, 'مرحبًا، أرغب في الاستفسار عن أسعار ومقاسات الرخام والجرانيت'))}" target="_blank" rel="noopener" class="btn btn-whatsapp btn-lg">واتساب مباشر</a>
    <a href="tel:${esc(phone1)}" class="btn btn-outline-light btn-lg" dir="ltr">📞 ${esc(phone1)}</a>
  `;

  // Categories
  const catGrid = document.getElementById('home-categories');
  catGrid.innerHTML = (categories || [])
    .map(
      (c, idx) => `
      <a href="/products?category=${encodeURIComponent(c.slug)}" class="category-card reveal">
        <span class="category-num">${String(idx + 1).padStart(2, '0')}</span>
        <h3>${esc(c.name_ar)}</h3>
        <p>${esc(c.description || '')}</p>
        <div class="category-meta">
          <span>${c.product_count > 0 ? `${c.product_count} منتج` : 'تصفح القسم'}</span>
          <span>←</span>
        </div>
      </a>`
    )
    .join('');

  // Featured products
  const prodRes = await fetch('/api/public/products?featured=1').then((r) => r.json());
  const prodGrid = document.getElementById('home-featured-products');
  const featured = (prodRes.products || []).slice(0, 6);
  prodGrid.innerHTML = featured.length
    ? featured.map(productCardHtml).join('')
    : '<div class="empty-state" style="grid-column:1/-1;background:var(--bg-elevated);color:var(--text-light-muted)">لا توجد منتجات مميزة معروضة حاليًا.</div>';

  // Custom sections added from /admin
  renderCustomSections(custom_sections, 'home', 'custom-sections-home');

  // Gallery preview (6 items)
  const galRes = await fetch('/api/public/gallery').then((r) => r.json());
  const galGrid = document.getElementById('home-gallery');
  galGrid.innerHTML = (galRes.images || [])
    .slice(0, 6)
    .map(
      (img) => `
      <a href="/gallery" class="gallery-item reveal">
        <img src="${esc(img.url)}" alt="${esc(img.title || 'معرض مصنع برديس')}" loading="lazy" />
        <div class="gallery-caption">
          <strong>${esc(img.title || '')}</strong>
          <span>${esc(img.album_name || '')}</span>
        </div>
      </a>`
    )
    .join('');

  // Gentle parallax on hero background
  const heroBg = document.getElementById('hero-bg');
  window.addEventListener(
    'scroll',
    () => {
      if (window.scrollY < window.innerHeight) {
        heroBg.style.transform = `scale(1.03) translateY(${window.scrollY * 0.14}px)`;
      }
    },
    { passive: true }
  );

  observeReveals();
})();
