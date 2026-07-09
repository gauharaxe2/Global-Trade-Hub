(function () {
  const grid = document.getElementById('products-grid');
  const pagination = document.getElementById('pagination');
  const resultsCount = document.getElementById('results-count');
  const resultsTitle = document.getElementById('results-title');

  const params = new URLSearchParams(window.location.search);
  let state = {
    q: params.get('q') || '',
    category: params.get('category') || '',
    country: '',
    min_price: '',
    max_price: '',
    dropship: '',
    featured: params.get('featured') || '',
    sort: params.get('sort') || 'relevance',
    page: 1
  };

  function productCardHtml(p) {
    const priceStr = p.price_max && p.price_max > p.price_min
      ? `$${Number(p.price_min).toFixed(2)} - $${Number(p.price_max).toFixed(2)}`
      : `$${Number(p.price_min).toFixed(2)}`;
    const img = p.main_image || `https://placehold.co/400x400/eef2f9/2f5faa?text=${encodeURIComponent((p.title||'Product').substring(0,20))}`;
    return `
    <a href="/products/${p.slug}" class="product-card group bg-white rounded-xl border border-gray-100 hover:shadow-cardHover transition overflow-hidden relative">
      <div class="relative overflow-hidden">
        <img src="${img}" class="w-full h-44 object-cover group-hover:scale-105 transition duration-300" loading="lazy" onerror="this.src='https://placehold.co/400x400/eef2f9/2f5faa?text=Product'"/>
        ${p.verified_badge ? '<span class="absolute top-2 left-2 bg-navy-900/80 text-white text-[10px] font-semibold px-2 py-1 rounded"><i class="fas fa-badge-check text-brand-400 mr-1"></i>Verified</span>' : ''}
        <button data-wishlist-btn data-product-id="${p.id}" class="absolute top-2 right-2 w-8 h-8 rounded-full bg-white/90 hover:bg-white flex items-center justify-center shadow transition">
          <i class="far fa-heart text-navy-700 text-sm"></i>
        </button>
      </div>
      <div class="p-3.5">
        <p class="text-sm font-medium text-navy-800 line-clamp-2 mb-1.5 min-h-[2.5rem]">${p.title}</p>
        <p class="text-brand-600 font-bold text-base">${priceStr}</p>
        <p class="text-xs text-gray-400 mt-0.5">MOQ ${p.min_order_qty || 1} ${p.unit || 'piece'}</p>
        <div class="flex items-center justify-between mt-2 pt-2 border-t border-gray-50">
          <span class="text-xs text-gray-400 truncate max-w-[65%]"><i class="fas fa-shop mr-1"></i>${p.supplier_name || ''}</span>
          <span class="flex items-center gap-1 text-xs text-amber-400"><i class="fas fa-star"></i><span class="text-gray-500">${Number(p.rating || 4.5).toFixed(1)}</span></span>
        </div>
      </div>
    </a>`;
  }

  function skeletons(n) {
    return Array(n).fill(0).map(() => `
      <div class="bg-white rounded-xl border border-gray-100 overflow-hidden">
        <div class="skeleton w-full h-44"></div>
        <div class="p-3.5 space-y-2">
          <div class="skeleton h-4 w-full rounded"></div>
          <div class="skeleton h-4 w-2/3 rounded"></div>
          <div class="skeleton h-3 w-1/2 rounded"></div>
        </div>
      </div>`).join('');
  }

  async function loadProducts() {
    grid.innerHTML = skeletons(8);
    const qp = new URLSearchParams();
    if (state.q) qp.set('q', state.q);
    if (state.category) qp.set('category', state.category);
    if (state.country) qp.set('country', state.country);
    if (state.min_price) qp.set('min_price', state.min_price);
    if (state.max_price) qp.set('max_price', state.max_price);
    if (state.dropship) qp.set('dropship', '1');
    if (state.featured) qp.set('featured', '1');
    qp.set('sort', state.sort);
    qp.set('page', state.page);
    qp.set('limit', 20);

    try {
      const res = await axios.get(`/api/products?${qp.toString()}`);
      const { products, total, total_pages, page } = res.data;
      if (state.q) {
        resultsTitle.textContent = `Results for "${state.q}"`;
      } else if (state.category) {
        resultsTitle.textContent = 'Products';
      }
      resultsCount.textContent = `${total} products found`;
      if (!products.length) {
        grid.innerHTML = `<div class="col-span-full text-center py-20 text-gray-400">
          <i class="fas fa-box-open text-4xl mb-3"></i><p>No products found. Try adjusting filters.</p>
        </div>`;
      } else {
        grid.innerHTML = products.map(productCardHtml).join('');
      }
      renderPagination(page, total_pages);
    } catch (err) {
      grid.innerHTML = `<div class="col-span-full text-center py-20 text-red-400">Failed to load products.</div>`;
    }
  }

  function renderPagination(page, totalPages) {
    if (totalPages <= 1) { pagination.innerHTML = ''; return; }
    let html = '';
    const btnClass = (active) => `w-9 h-9 flex items-center justify-center rounded-lg text-sm font-medium transition ${active ? 'bg-brand-500 text-white' : 'bg-white border border-gray-200 text-navy-700 hover:bg-gray-50'}`;
    if (page > 1) html += `<button data-page="${page - 1}" class="${btnClass(false)}"><i class="fas fa-chevron-left"></i></button>`;
    const start = Math.max(1, page - 2);
    const end = Math.min(totalPages, page + 2);
    for (let i = start; i <= end; i++) {
      html += `<button data-page="${i}" class="${btnClass(i === page)}">${i}</button>`;
    }
    if (page < totalPages) html += `<button data-page="${page + 1}" class="${btnClass(false)}"><i class="fas fa-chevron-right"></i></button>`;
    pagination.innerHTML = html;
    pagination.querySelectorAll('button').forEach((b) => {
      b.addEventListener('click', () => { state.page = parseInt(b.dataset.page); loadProducts(); window.scrollTo({top:0,behavior:'smooth'}); });
    });
  }

  // Filter bindings
  const catSel = document.getElementById('filter-category');
  const countrySel = document.getElementById('filter-country');
  const minPriceInput = document.getElementById('filter-min-price');
  const maxPriceInput = document.getElementById('filter-max-price');
  const dropshipCheck = document.getElementById('filter-dropship');
  const sortSelect = document.getElementById('sort-select');
  const applyBtn = document.getElementById('apply-filters');
  const clearBtn = document.getElementById('clear-filters');

  if (catSel && state.category) catSel.value = state.category;
  if (sortSelect) sortSelect.value = state.sort;

  applyBtn?.addEventListener('click', () => {
    state.category = catSel.value;
    state.country = countrySel.value;
    state.min_price = minPriceInput.value;
    state.max_price = maxPriceInput.value;
    state.dropship = dropshipCheck.checked ? '1' : '';
    state.page = 1;
    loadProducts();
  });

  clearBtn?.addEventListener('click', () => {
    catSel.value = ''; countrySel.value = ''; minPriceInput.value = ''; maxPriceInput.value = ''; dropshipCheck.checked = false;
    state = { ...state, category: '', country: '', min_price: '', max_price: '', dropship: '', page: 1 };
    loadProducts();
  });

  sortSelect?.addEventListener('change', () => { state.sort = sortSelect.value; state.page = 1; loadProducts(); });

  document.body.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-wishlist-btn]');
    if (!btn) return;
    e.preventDefault(); e.stopPropagation();
    try {
      const res = await axios.post('/api/wishlist', { product_id: parseInt(btn.dataset.productId) });
      const icon = btn.querySelector('i');
      if (res.data.wishlisted) { icon.classList.remove('far'); icon.classList.add('fas','text-brand-500'); GTH.toast('Added to wishlist'); }
      else { icon.classList.add('far'); icon.classList.remove('fas','text-brand-500'); GTH.toast('Removed from wishlist','info'); }
    } catch (err) {
      if (err.response && err.response.status === 401) window.location.href = '/login?redirect=/products';
      else GTH.toast('Something went wrong', 'error');
    }
  });

  loadProducts();
})();
