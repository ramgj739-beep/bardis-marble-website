(async () => {
  const { settings, custom_sections } = await Bardis.initCommon();
  const { esc, waUrl, renderCustomSections, observeReveals } = Bardis;

  const nameAr = settings.factory_name_ar || 'مصنع برديس للرخام والجرانيت';
  const address = settings.address || 'سوهاج الجديدة – منطقة المصانع';
  const phone1 = settings.phone_1 || '01223393404';
  const phone2 = settings.phone_2 || '01128115830';
  const wa1 = settings.whatsapp_1 || phone1;
  const wa2 = settings.whatsapp_2 || phone2;
  const mapsUrl = settings.maps_url || 'https://maps.app.goo.gl/CZ5QnAP86nNfT9m17?g_st=ac';
  const mapQuery = settings.maps_embed_query || 'New Sohag Industrial Zone, Sohag, Egypt';

  document.getElementById('contact-name').textContent = nameAr;
  document.getElementById('maps-direct-link').href = mapsUrl;
  document.getElementById('google-map-iframe').src =
    `https://maps.google.com/maps?q=${encodeURIComponent(mapQuery)}&t=&z=13&ie=UTF8&iwloc=&output=embed`;

  document.getElementById('contact-info-list').innerHTML = `
    <div class="info-item">
      <span class="info-label">العنوان</span>
      <span class="info-value">${esc(address)}</span>
      <a href="${esc(mapsUrl)}" target="_blank" rel="noopener" style="color:var(--gold-dark);font-weight:700;font-size:0.9rem">عرض الموقع على خرائط Google ↗</a>
    </div>
    <div class="info-item">
      <span class="info-label">رقم الهاتف الأول</span>
      <span class="info-value" dir="ltr" style="text-align:right">${esc(phone1)}</span>
      <div class="phone-actions">
        <a href="tel:${esc(phone1)}" class="btn btn-dark btn-sm">اتصال مباشر</a>
        <a href="${esc(waUrl(wa1, 'مرحبًا، أرغب في التواصل مع مصنع برديس للرخام والجرانيت'))}" target="_blank" rel="noopener" class="btn btn-whatsapp btn-sm">واتساب</a>
      </div>
    </div>
    <div class="info-item">
      <span class="info-label">رقم الهاتف الثاني</span>
      <span class="info-value" dir="ltr" style="text-align:right">${esc(phone2)}</span>
      <div class="phone-actions">
        <a href="tel:${esc(phone2)}" class="btn btn-dark btn-sm">اتصال مباشر</a>
        <a href="${esc(waUrl(wa2, 'مرحبًا، أرغب في التواصل مع مصنع برديس للرخام والجرانيت'))}" target="_blank" rel="noopener" class="btn btn-whatsapp btn-sm">واتساب</a>
      </div>
    </div>
    <div class="info-item">
      <span class="info-label">مواعيد العمل</span>
      <span class="info-value" style="font-size:0.98rem">${esc(settings.working_hours || 'السبت – الخميس: 9:00 صباحًا – 6:00 مساءً')}</span>
    </div>
  `;

  // Pre-fill product if arriving from product detail page
  const qs = new URLSearchParams(window.location.search);
  const preProduct = qs.get('product');
  const preProductId = qs.get('product_id');
  if (preProduct) {
    document.getElementById('inq-product').value = preProduct;
  }

  // Inquiry form submit
  const form = document.getElementById('inquiry-form');
  const alertEl = document.getElementById('inquiry-alert');
  const submitBtn = document.getElementById('inq-submit');

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    alertEl.innerHTML = '';
    submitBtn.disabled = true;
    submitBtn.textContent = 'جاري الإرسال...';

    const payload = {
      customer_name: document.getElementById('inq-name').value.trim(),
      phone: document.getElementById('inq-phone').value.trim(),
      email: document.getElementById('inq-email').value.trim(),
      product_name: document.getElementById('inq-product').value.trim(),
      product_id: preProductId ? Number(preProductId) : null,
      subject: document.getElementById('inq-subject').value.trim(),
      message: document.getElementById('inq-message').value.trim(),
    };

    try {
      const res = await fetch('/api/public/inquiries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        alertEl.innerHTML = `<div class="alert alert-error">${esc(data.error || 'تعذر إرسال الاستفسار')}</div>`;
      } else {
        alertEl.innerHTML = `<div class="alert alert-success">${esc(data.message)}</div>`;
        form.reset();
      }
    } catch {
      alertEl.innerHTML = `<div class="alert alert-error">حدث خطأ في الاتصال. يرجى المحاولة مرة أخرى أو التواصل عبر واتساب.</div>`;
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = 'إرسال الاستفسار';
    }
  });

  renderCustomSections(custom_sections, 'contact', 'custom-sections-contact');
  observeReveals();
})();
