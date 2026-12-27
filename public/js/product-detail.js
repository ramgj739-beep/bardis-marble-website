(async () => {
  const { settings } = await Bardis.initCommon();
  const { esc, formatPrice, availabilityClass, waUrl, productCardHtml, showToast, observeReveals } = Bardis;

  const parts = window.location.pathname.split('/').filter(Boolean);
  const slug = decodeURIComponent(parts[parts.length - 1] || '');
  const container = document.getElementById('product-detail-container');

  const res = await fetch(`/api/public/products/${encodeURIComponent(slug)}`);
  if (!res.ok) {
    container.innerHTML = `
      <div class="empty-state">
        <h2>المنتج غير موجود</h2>
        <p>ربما تم نقله أو حذفه من الكتالوج.</p>
        <a href="/products" class="btn btn-gold">العودة إلى المنتجات</a>
      </div>`;
    return;
  }

  const { product: p, related } = await res.json();
  const pr = formatPrice(p);
  const phone1 = settings.phone_1 || '01223393404';
  const wa1 = settings.whatsapp_1 || phone1;
  const pageUrl = window.location.href;

  document.getElementById('product-breadcrumb').innerHTML = `
    <a href="/">الرئيسية</a> <span>/</span>
    <a href="/products">المنتجات</a> <span>/</span>
    ${p.category_slug ? `<a href="/products?category=${encodeURIComponent(p.category_slug)}">${esc(p.category_name)}</a> <span>/</span>` : ''}
    <span>${esc(p.name)}</span>
  `;

  const images = p.images && p.images.length ? p.images : [{ url: p.primary_image, alt_text: p.name }];
  const specsEntries = Object.entries(p.specs || {});
  const metaRows = [
    ['التصنيف', p.category_name],
    ['حالة التوفر', p.availability],
    ['اللون', p.color],
    ['بلد المنشأ', p.origin],
    ['المقاسات المتاحة', p.sizes],
    ['الاستخدامات', p.uses],
    ...specsEntries,
  ].filter(([, v]) => v);

  const waOrderText = `مرحبًا، أرغب في الاستفسار عن المنتج التالي من مصنع برديس للرخام والجرانيت:\n- ${p.name}\n- الرابط: ${pageUrl}`;
  const shareText = `شاهد ${p.name} من مصنع برديس للرخام والجرانيت:\n${pageUrl}`;

  container.innerHTML = `
    <div class="detail-grid">
      <div>
        <div class="gallery-main" id="detail-main-wrap">
          <img id="detail-main-img" src="${esc(images[0].url)}" alt="${esc(images[0].alt_text || p.name)}" />
        </div>
        ${
          images.length > 1
            ? `<div class="thumbs-row" id="detail-thumbs">
                ${images
                  .map(
                    (img, i) => `
                  <button type="button" class="thumb-btn ${i === 0 ? 'active' : ''}" data-src="${esc(img.url)}" data-alt="${esc(img.alt_text || p.name)}">
                    <img src="${esc(img.url)}" alt="${esc(img.alt_text || p.name)}" />
                  </button>`
                  )
                  .join('')}
              </div>`
            : ''
        }
      </div>

      <div class="detail-info">
        <span class="product-badge ${availabilityClass(p.availability)}" style="position:static;display:inline-block">${esc(p.availability)}</span>
        ${p.category_name ? `<span class="section-label" style="margin-right:0.75rem">${esc(p.category_name)}</span>` : ''}
        <h1>${esc(p.name)}</h1>
        <p style="color:var(--text-dark-muted);font-size:1.03rem;line-height:1.9;white-space:pre-line">${esc(p.description || '')}</p>

        <div class="detail-price-box">
          <div>
            <div style="font-size:0.84rem;color:var(--text-light-muted)">السعر</div>
            <strong>${esc(pr.text)}</strong>
          </div>
          <a href="${esc(waUrl(wa1, waOrderText))}" target="_blank" rel="noopener" class="btn btn-gold">اطلب عرض سعر الآن</a>
        </div>

        <h2 style="font-size:1.18rem;margin:1.6rem 0 0.5rem">المواصفات والتفاصيل الفنية</h2>
        <table class="specs-table">
          <tbody>
            ${metaRows
              .map(
                ([k, v]) => `
              <tr>
                <th>${esc(k)}</th>
                <td>${esc(v)}</td>
              </tr>`
              )
              .join('')}
          </tbody>
        </table>

        <div class="detail-actions">
          <a href="${esc(waUrl(wa1, waOrderText))}" target="_blank" rel="noopener" class="btn btn-whatsapp">استفسار عبر واتساب</a>
          <a href="tel:${esc(phone1)}" class="btn btn-dark" dir="ltr">📞 ${esc(phone1)}</a>
          <a href="https://wa.me/?text=${encodeURIComponent(shareText)}" target="_blank" rel="noopener" class="btn btn-outline-dark">مشاركة عبر واتساب</a>
          <button type="button" class="btn btn-outline-dark" id="copy-product-link">نسخ الرابط</button>
          <a href="/contact?product=${encodeURIComponent(p.name)}&product_id=${p.id}" class="btn btn-outline-dark">إرسال نموذج استفسار</a>
        </div>
      </div>
    </div>
  `;

  // Thumbnails switching
  const mainImg = document.getElementById('detail-main-img');
  document.querySelectorAll('#detail-thumbs .thumb-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#detail-thumbs .thumb-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      mainImg.src = btn.dataset.src;
      mainImg.alt = btn.dataset.alt;
    });
  });

  // Lightbox zoom
  const lb = document.getElementById('detail-lightbox');
  const lbImg = document.getElementById('dlb-img');
  document.getElementById('detail-main-wrap').addEventListener('click', () => {
    lbImg.src = mainImg.src;
    lb.classList.add('open');
  });
  document.getElementById('dlb-close').addEventListener('click', () => lb.classList.remove('open'));
  lb.addEventListener('click', (e) => {
    if (e.target === lb) lb.classList.remove('open');
  });

  // Copy link
  document.getElementById('copy-product-link').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(pageUrl);
      showToast('تم نسخ رابط المنتج بنجاح');
    } catch {
      showToast('تعذر النسخ التلقائي');
    }
  });

  // Related products
  if (related && related.length) {
    document.getElementById('related-section').style.display = 'block';
    document.getElementById('related-grid').innerHTML = related.map(productCardHtml).join('');
    observeReveals();
  }
})();
