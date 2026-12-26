(async () => {
  const { categories } = await Bardis.initCommon();
  const { esc, productCardHtml, observeReveals } = Bardis;

  const params = new URLSearchParams(window.location.search);
  const state = {
    category: params.get('category') || 'all',
    q: params.get('q') || '',
    origin: 'all',
    color: 'all',
    availability: 'all',
    sort: 'featured',
  };

  const qEl = document.getElementById('filter-q');
  const originEl = document.getElementById('filter-origin');
  const colorEl = document.getElementById('filter-color');
  const availEl = document.getElementById('filter-availability');
  const sortEl = document.getElementById('filter-sort');
  const chipsEl = document.getElementById('category-chips');
  const gridEl = document.getElementById('products-grid');
  const countEl = document.getElementById('results-count');

  qEl.value = state.q;
  let facetsInitialized = false;

  function renderChips() {
    const allChip = `<button type="button" class="chip ${state.category === 'all' ? 'active' : ''}" data-cat="all">جميع التصنيفات</button>`;
    const rest = (categories || [])
      .map(
        (c) =>
          `<button type="button" class="chip ${state.category === c.slug ? 'active' : ''}" data-cat="${esc(c.slug)}">${esc(c.name_ar)}</button>`
      )
      .join('');
    chipsEl.innerHTML = allChip + rest;
    chipsEl.querySelectorAll('.chip').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.category = btn.dataset.cat;
        const url = new URL(window.location);
        if (state.category === 'all') url.searchParams.delete('category');
        else url.searchParams.set('category', state.category);
        window.history.replaceState({}, '', url);
        renderChips();
        loadProducts();
      });
    });
  }

  async function loadProducts() {
    const qs = new URLSearchParams();
    if (state.q.trim()) qs.set('q', state.q.trim());
    if (state.category !== 'all') qs.set('category', state.category);
    if (state.origin !== 'all') qs.set('origin', state.origin);
    if (state.color !== 'all') qs.set('color', state.color);
    if (state.availability !== 'all') qs.set('availability', state.availability);
    qs.set('sort', state.sort);

    gridEl.innerHTML = '<div class="empty-state" style="grid-column:1/-1">جاري تحميل المنتجات...</div>';
    const data = await fetch(`/api/public/products?${qs.toString()}`).then((r) => r.json());

    if (!facetsInitialized && data.facets) {
      facetsInitialized = true;
      (data.facets.origins || []).forEach((o) => {
        const opt = document.createElement('option');
        opt.value = o;
        opt.textContent = o;
        originEl.appendChild(opt);
      });
      (data.facets.colors || []).forEach((c) => {
        const opt = document.createElement('option');
        opt.value = c;
        opt.textContent = c;
        colorEl.appendChild(opt);
      });
    }

    const list = data.products || [];
    countEl.textContent = `عدد النتائج: ${list.length} منتج`;
    if (!list.length) {
      gridEl.innerHTML = `
        <div class="empty-state" style="grid-column:1/-1">
          <h3 style="margin-top:0">لا توجد منتجات مطابقة لبحثك</h3>
          <p>جرّب تعديل كلمات البحث أو اختيار تصنيف آخر.</p>
        </div>`;
      return;
    }
    gridEl.innerHTML = list.map(productCardHtml).join('');
    observeReveals();
  }

  let debounce;
  qEl.addEventListener('input', () => {
    clearTimeout(debounce);
    debounce = setTimeout(() => {
      state.q = qEl.value;
      loadProducts();
    }, 240);
  });

  originEl.addEventListener('change', () => {
    state.origin = originEl.value;
    loadProducts();
  });
  colorEl.addEventListener('change', () => {
    state.color = colorEl.value;
    loadProducts();
  });
  availEl.addEventListener('change', () => {
    state.availability = availEl.value;
    loadProducts();
  });
  sortEl.addEventListener('change', () => {
    state.sort = sortEl.value;
    loadProducts();
  });

  document.getElementById('reset-filters').addEventListener('click', () => {
    state.category = 'all';
    state.q = '';
    state.origin = 'all';
    state.color = 'all';
    state.availability = 'all';
    state.sort = 'featured';
    qEl.value = '';
    originEl.value = 'all';
    colorEl.value = 'all';
    availEl.value = 'all';
    sortEl.value = 'featured';
    window.history.replaceState({}, '', '/products');
    renderChips();
    loadProducts();
  });

  renderChips();
  await loadProducts();
})();
