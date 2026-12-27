/* Shared client helpers for Bardis Marble & Granite public pages */
window.Bardis = (() => {
  let siteDataPromise = null;

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatPrice(product) {
    if (product.hide_price || product.price === null || product.price === undefined || product.price === '') {
      return { text: 'السعر عند الاستفسار', isInquiry: true };
    }
    const num = Number(product.price);
    if (!Number.isFinite(num)) return { text: 'السعر عند الاستفسار', isInquiry: true };
    return {
      text: `${num.toLocaleString('ar-EG')} ${product.price_unit || 'ج.م / م²'}`,
      isInquiry: false,
    };
  }

  function availabilityClass(status) {
    if (status === 'متوفر') return 'badge-available';
    if (status === 'متوفر بالطلب') return 'badge-order';
    return 'badge-out';
  }

  function waUrl(phone, text = '') {
    const clean = String(phone || '201223393404').replace(/[^\d]/g, '');
    const intl = clean.startsWith('20') ? clean : clean.startsWith('0') ? `20${clean.slice(1)}` : clean;
    const base = `https://wa.me/${intl}`;
    return text ? `${base}?text=${encodeURIComponent(text)}` : base;
  }

  function showToast(msg) {
    let el = document.getElementById('bardis-toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'bardis-toast';
      el.className = 'toast';
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(el._timer);
    el._timer = setTimeout(() => el.classList.remove('show'), 3200);
  }

  async function fetchSiteData() {
    if (!siteDataPromise) {
      siteDataPromise = fetch('/api/public/site').then((r) => r.json());
    }
    return siteDataPromise;
  }

  function productCardHtml(p) {
    const pr = formatPrice(p);
    const metaBits = [];
    if (p.origin) metaBits.push(`<span>المنشأ: ${esc(p.origin)}</span>`);
    if (p.color) metaBits.push(`<span>اللون: ${esc(p.color)}</span>`);
    return `
      <article class="product-card reveal">
        <a href="/product/${encodeURIComponent(p.slug)}" class="product-img-wrap" aria-label="${esc(p.name)}">
          <img src="${esc(p.primary_image)}" alt="${esc(p.name)}" loading="lazy" />
          <span class="product-badge ${availabilityClass(p.availability)}">${esc(p.availability)}</span>
          ${p.category_name ? `<span class="product-cat-tag">${esc(p.category_name)}</span>` : ''}
        </a>
        <div class="product-body">
          <h3 class="product-title"><a href="/product/${encodeURIComponent(p.slug)}">${esc(p.name)}</a></h3>
          <div class="product-meta-row">${metaBits.join('')}</div>
          <div class="product-price">
            <span class="${pr.isInquiry ? 'price-inquiry' : 'price-value'}">${esc(pr.text)}</span>
            <a href="/product/${encodeURIComponent(p.slug)}" class="btn btn-outline-dark btn-sm">التفاصيل</a>
          </div>
        </div>
      </article>
    `;
  }

  function renderHeader(settings, activePath) {
    const nameAr = settings.factory_name_ar || 'مصنع برديس للرخام والجرانيت';
    const nameEn = settings.factory_name_en || 'Bardis Marble & Granite';
    const logo = settings.logo_url || '/assets/logo.svg';
    const phone1 = settings.phone_1 || '01223393404';
    const wa1 = settings.whatsapp_1 || phone1;

    const links = [
      { href: '/', label: 'الرئيسية' },
      { href: '/products', label: 'المنتجات' },
      { href: '/gallery', label: 'معرض الصور' },
      { href: '/about', label: 'من نحن' },
      { href: '/contact', label: 'تواصل معنا' },
    ];

    const navHtml = links
      .map(
        (l) =>
          `<a class="nav-link ${activePath === l.href || (l.href === '/products' && activePath.startsWith('/product/')) ? 'active' : ''}" href="${l.href}">${l.label}</a>`
      )
      .join('');

    const headerMount = document.getElementById('site-header');
    if (!headerMount) return;
    headerMount.className = 'site-header';
    headerMount.innerHTML = `
      <div class="container header-inner">
        <a href="/" class="brand">
          <img src="${esc(logo)}" alt="${esc(nameAr)}" class="brand-logo" />
          <div class="brand-text">
            <span class="brand-ar">${esc(nameAr)}</span>
            <span class="brand-en">${esc(nameEn)}</span>
          </div>
        </a>
        <nav class="main-nav" aria-label="القائمة الرئيسية">${navHtml}</nav>
        <div class="header-actions">
          <a class="btn btn-gold btn-sm" href="${esc(waUrl(wa1, 'مرحبًا، أرغب في الاستفسار عن الرخام والجرانيت من مصنع برديس'))}" target="_blank" rel="noopener">واتساب سريع</a>
          <button class="mobile-menu-btn" id="mobile-menu-open" aria-label="فتح القائمة">☰</button>
        </div>
      </div>
    `;

    let drawer = document.getElementById('mobile-drawer');
    if (!drawer) {
      drawer = document.createElement('div');
      drawer.id = 'mobile-drawer';
      drawer.className = 'mobile-drawer';
      document.body.appendChild(drawer);
    }
    drawer.innerHTML = `
      <div class="drawer-panel">
        <div class="drawer-top">
          <div class="brand">
            <img src="${esc(logo)}" alt="${esc(nameAr)}" class="brand-logo" />
            <div class="brand-text">
              <span class="brand-ar" style="font-size:0.9rem">${esc(nameAr)}</span>
              <span class="brand-en">${esc(nameEn)}</span>
            </div>
          </div>
          <button class="drawer-close" id="mobile-menu-close" aria-label="إغلاق">×</button>
        </div>
        <nav class="drawer-nav">${navHtml}</nav>
        <div class="drawer-footer">
          <a class="btn btn-gold" href="tel:${esc(phone1)}">اتصال: ${esc(phone1)}</a>
          <a class="btn btn-whatsapp" href="${esc(waUrl(wa1, 'مرحبًا، أرغب في الاستفسار من مصنع برديس للرخام والجرانيت'))}" target="_blank" rel="noopener">تواصل عبر واتساب</a>
        </div>
      </div>
    `;

    const openBtn = document.getElementById('mobile-menu-open');
    const closeBtn = document.getElementById('mobile-menu-close');
    openBtn?.addEventListener('click', () => drawer.classList.add('open'));
    closeBtn?.addEventListener('click', () => drawer.classList.remove('open'));
    drawer.addEventListener('click', (e) => {
      if (e.target === drawer) drawer.classList.remove('open');
    });

    window.addEventListener('scroll', () => {
      headerMount.classList.toggle('scrolled', window.scrollY > 36);
    }, { passive: true });
  }

  function renderFooter(settings) {
    const mount = document.getElementById('site-footer');
    if (!mount) return;
    const nameAr = settings.factory_name_ar || 'مصنع برديس للرخام والجرانيت';
    const nameEn = settings.factory_name_en || 'Bardis Marble & Granite Factory';
    const logo = settings.logo_url || '/assets/logo.svg';
    const phone1 = settings.phone_1 || '01223393404';
    const phone2 = settings.phone_2 || '01128115830';
    const wa1 = settings.whatsapp_1 || phone1;
    const address = settings.address || 'سوهاج الجديدة – منطقة المصانع';
    const mapsUrl = settings.maps_url || 'https://maps.app.goo.gl/CZ5QnAP86nNfT9m17?g_st=ac';
    const year = new Date().getFullYear();

    mount.className = 'site-footer';
    mount.innerHTML = `
      <div class="container">
        <div class="footer-grid">
          <div class="footer-col">
            <a href="/" class="brand" style="margin-bottom:1rem">
              <img src="${esc(logo)}" alt="${esc(nameAr)}" class="brand-logo" />
              <div class="brand-text">
                <span class="brand-ar">${esc(nameAr)}</span>
                <span class="brand-en">${esc(nameEn)}</span>
              </div>
            </a>
            <p style="color:var(--text-light-muted);font-size:0.93rem;max-width:420px;margin:0">
              ${esc(settings.about_short || '')}
            </p>
          </div>
          <div class="footer-col">
            <h4>روابط سريعة</h4>
            <ul class="footer-links">
              <li><a href="/">الصفحة الرئيسية</a></li>
              <li><a href="/products">جميع المنتجات</a></li>
              <li><a href="/gallery">معرض الصور والأعمال</a></li>
              <li><a href="/about">من نحن</a></li>
              <li><a href="/contact">تواصل معنا</a></li>
            </ul>
          </div>
          <div class="footer-col">
            <h4>بيانات التواصل</h4>
            <ul class="footer-links">
              <li>📍 ${esc(address)}</li>
              <li>📞 <a href="tel:${esc(phone1)}" dir="ltr">${esc(phone1)}</a></li>
              <li>📞 <a href="tel:${esc(phone2)}" dir="ltr">${esc(phone2)}</a></li>
              <li>🕒 ${esc(settings.working_hours || 'السبت – الخميس: 9 ص – 6 م')}</li>
              <li><a href="${esc(mapsUrl)}" target="_blank" rel="noopener" style="color:var(--gold-light)">فتح الموقع على خرائط Google ↗</a></li>
            </ul>
          </div>
        </div>
        <div class="footer-bottom">
          <span>© ${year} ${esc(settings.footer_note || nameAr)}</span>
          <span>${esc(address)}</span>
        </div>
      </div>
    `;

    // Floating WhatsApp quick button on all public pages
    if (!document.getElementById('floating-wa')) {
      const f = document.createElement('a');
      f.id = 'floating-wa';
      f.className = 'floating-wa';
      f.href = waUrl(wa1, 'مرحبًا، أرغب في الاستفسار عن أسعار ومقاسات الرخام والجرانيت من مصنع برديس');
      f.target = '_blank';
      f.rel = 'noopener';
      f.setAttribute('aria-label', 'تواصل عبر واتساب');
      f.innerHTML = `<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M20.52 3.48A11.86 11.86 0 0 0 12.06 0C5.46 0 .09 5.37.09 11.97c0 2.11.55 4.17 1.6 5.99L0 24l6.21-1.63a11.93 11.93 0 0 0 5.84 1.49h.01c6.6 0 11.97-5.37 11.97-11.97 0-3.2-1.25-6.2-3.51-8.41ZM12.06 21.84h-.01a9.87 9.87 0 0 1-5.03-1.38l-.36-.21-3.68.96.98-3.59-.24-.37a9.86 9.86 0 0 1-1.51-5.28c0-5.45 4.43-9.88 9.88-9.88 2.64 0 5.12 1.03 6.98 2.9a9.81 9.81 0 0 1 2.89 6.99c0 5.45-4.44 9.86-9.9 9.86Zm5.42-7.4c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.64.07-.3-.15-1.25-.46-2.38-1.47-.88-.79-1.47-1.76-1.65-2.05-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.07-.15-.67-1.61-.92-2.2-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.21 3.08c.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.63.71.23 1.36.2 1.87.12.57-.09 1.76-.72 2.01-1.41.25-.69.25-1.29.17-1.41-.07-.13-.27-.2-.57-.35Z"/></svg><span>تواصل واتساب</span>`;
      document.body.appendChild(f);
    }
  }

  function observeReveals() {
    const els = document.querySelectorAll('.reveal:not(.visible)');
    if (!('IntersectionObserver' in window)) {
      els.forEach((e) => e.classList.add('visible'));
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('visible');
            io.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.02, rootMargin: '0px 0px 40px 0px' }
    );
    els.forEach((e) => {
      const rect = e.getBoundingClientRect();
      if (rect.top < window.innerHeight + 60) {
        e.target.classList.add('visible');
      } else {
        io.observe(e);
      }
    });
  }

  function renderCustomSections(sections, pageName, mountId) {
    const mount = document.getElementById(mountId);
    if (!mount) return;
    const filtered = (sections || []).filter((s) => s.page === pageName);
    if (!filtered.length) return;
    mount.innerHTML = filtered
      .map(
        (s, idx) => `
      <section class="section ${idx % 2 === 1 ? 'section-sand' : ''}">
        <div class="container">
          <div class="${s.image_url ? 'about-split' : 'section-head center'} reveal">
            <div>
              ${s.subtitle ? `<span class="section-label">${esc(s.subtitle)}</span>` : ''}
              <h2 class="section-title">${esc(s.title)}</h2>
              <p class="section-desc" style="white-space:pre-line">${esc(s.content || '')}</p>
              ${
                s.cta_text && s.cta_link
                  ? `<div style="margin-top:1.4rem"><a class="btn btn-gold" href="${esc(s.cta_link)}">${esc(s.cta_text)}</a></div>`
                  : ''
              }
            </div>
            ${s.image_url ? `<div class="about-media"><img src="${esc(s.image_url)}" alt="${esc(s.title)}" loading="lazy" /></div>` : ''}
          </div>
        </div>
      </section>`
      )
      .join('');
  }

  async function initCommon() {
    const data = await fetchSiteData();
    const path = window.location.pathname;
    renderHeader(data.settings, path);
    renderFooter(data.settings);
    observeReveals();

    // Real visit tracking (once per page load)
    fetch('/api/public/visit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path }),
    }).catch(() => {});

    return data;
  }

  return {
    esc,
    formatPrice,
    availabilityClass,
    waUrl,
    showToast,
    fetchSiteData,
    productCardHtml,
    observeReveals,
    renderCustomSections,
    initCommon,
  };
})();
