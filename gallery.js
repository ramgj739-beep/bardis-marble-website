(async () => {
  await Bardis.initCommon();
  const { esc, observeReveals } = Bardis;

  const tabsEl = document.getElementById('album-tabs');
  const gridEl = document.getElementById('gallery-grid');
  const lb = document.getElementById('gallery-lightbox');
  const lbImg = document.getElementById('lb-img');
  const lbTitle = document.getElementById('lb-title');
  const lbDesc = document.getElementById('lb-desc');

  let currentAlbum = 'all';
  let currentImages = [];
  let lbIndex = 0;

  async function loadGallery() {
    const qs = currentAlbum === 'all' ? '' : `?album=${encodeURIComponent(currentAlbum)}`;
    const data = await fetch(`/api/public/gallery${qs}`).then((r) => r.json());
    const albums = data.albums || [];
    currentImages = data.images || [];

    tabsEl.innerHTML =
      `<button type="button" class="chip ${currentAlbum === 'all' ? 'active' : ''}" data-album="all">جميع الصور</button>` +
      albums
        .map(
          (a) =>
            `<button type="button" class="chip ${currentAlbum === a.slug ? 'active' : ''}" data-album="${esc(a.slug)}">${esc(a.name)} (${a.image_count})</button>`
        )
        .join('');

    tabsEl.querySelectorAll('.chip').forEach((btn) => {
      btn.addEventListener('click', () => {
        currentAlbum = btn.dataset.album;
        loadGallery();
      });
    });

    if (!currentImages.length) {
      gridEl.innerHTML = '<div class="empty-state" style="grid-column:1/-1">لا توجد صور في هذا الألبوم حاليًا.</div>';
      return;
    }

    gridEl.innerHTML = currentImages
      .map(
        (img, i) => `
        <div class="gallery-item reveal" data-idx="${i}" role="button" tabindex="0" aria-label="تكبير الصورة ${esc(img.title || '')}">
          <img src="${esc(img.url)}" alt="${esc(img.title || 'معرض مصنع برديس')}" loading="lazy" />
          <div class="gallery-caption">
            <strong>${esc(img.title || '')}</strong>
            <span>${esc(img.album_name || '')}</span>
          </div>
        </div>`
      )
      .join('');

    gridEl.querySelectorAll('.gallery-item').forEach((el) => {
      const open = () => openLightbox(Number(el.dataset.idx));
      el.addEventListener('click', open);
      el.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          open();
        }
      });
    });

    observeReveals();
  }

  function showSlide() {
    const img = currentImages[lbIndex];
    if (!img) return;
    lbImg.src = img.url;
    lbImg.alt = img.title || '';
    lbTitle.textContent = img.title || '';
    lbDesc.textContent = img.description || img.album_name || '';
  }

  function openLightbox(idx) {
    lbIndex = idx;
    showSlide();
    lb.classList.add('open');
  }

  function closeLightbox() {
    lb.classList.remove('open');
  }

  function prevSlide() {
    lbIndex = (lbIndex - 1 + currentImages.length) % currentImages.length;
    showSlide();
  }

  function nextSlide() {
    lbIndex = (lbIndex + 1) % currentImages.length;
    showSlide();
  }

  document.getElementById('lb-close').addEventListener('click', closeLightbox);
  document.getElementById('lb-prev').addEventListener('click', prevSlide);
  document.getElementById('lb-next').addEventListener('click', nextSlide);
  lb.addEventListener('click', (e) => {
    if (e.target === lb) closeLightbox();
  });
  document.addEventListener('keydown', (e) => {
    if (!lb.classList.contains('open')) return;
    if (e.key === 'Escape') closeLightbox();
    if (e.key === 'ArrowRight') prevSlide();
    if (e.key === 'ArrowLeft') nextSlide();
  });

  await loadGallery();
})();
