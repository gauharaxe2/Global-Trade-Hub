(function () {
  const grid = document.getElementById('suppliers-grid');
  const pagination = document.getElementById('pagination');
  const resultsCount = document.getElementById('results-count');

  let state = { q: '', type: '', country: '', verified: '', page: 1 };

  function flagFor(country) {
    const flags = {
      'United States': '🇺🇸', 'China': '🇨🇳', 'Germany': '🇩🇪', 'India': '🇮🇳', 'United Kingdom': '🇬🇧',
      'Vietnam': '🇻🇳', 'Italy': '🇮🇹', 'Turkey': '🇹🇷', 'South Korea': '🇰🇷', 'Japan': '🇯🇵',
      'Mexico': '🇲🇽', 'Brazil': '🇧🇷', 'Spain': '🇪🇸', 'France': '🇫🇷', 'Indonesia': '🇮🇩',
      'Thailand': '🇹🇭', 'Poland': '🇵🇱', 'Netherlands': '🇳🇱', 'Canada': '🇨🇦', 'UAE': '🇦🇪',
      'Pakistan': '🇵🇰', 'Bangladesh': '🇧🇩', 'Malaysia': '🇲🇾', 'Taiwan': '🇹🇼'
    };
    return flags[country] || '🌍';
  }

  function supplierCard(s) {
    return `
    <a href="/suppliers/${s.slug}" class="bg-white border border-gray-100 rounded-xl p-5 hover:shadow-cardHover transition">
      <div class="flex items-center gap-3 mb-3">
        <div class="w-12 h-12 rounded-lg bg-navy-800 text-white flex items-center justify-center font-bold text-lg shrink-0">${(s.company_name||'S')[0]}</div>
        <div class="min-w-0 flex-1">
          <div class="flex items-center gap-1.5">
            <p class="font-semibold text-navy-900 truncate">${s.company_name}</p>
            ${s.verified_badge ? '<i class="fas fa-badge-check text-brand-500 text-sm" title="Verified"></i>' : ''}
          </div>
          <p class="text-xs text-gray-400 capitalize">${s.business_type} · ${flagFor(s.country)} ${s.country}</p>
        </div>
      </div>
      <p class="text-xs text-gray-500 line-clamp-2 mb-3 min-h-[2rem]">${s.main_products || ''}</p>
      <div class="flex items-center justify-between text-sm">
        <div class="flex items-center gap-1 text-amber-400 text-xs">
          <i class="fas fa-star"></i><span class="text-navy-700 font-medium">${Number(s.rating).toFixed(1)}</span>
          <span class="text-gray-400">(${s.total_reviews})</span>
        </div>
        <span class="text-gray-400 text-xs">${s.product_count} products</span>
      </div>
      ${s.gold_supplier ? '<span class="badge-gold inline-block mt-3 text-white text-[10px] font-bold px-2 py-1 rounded"><i class="fas fa-crown mr-1"></i>GOLD SUPPLIER</span>' : ''}
    </a>`;
  }

  async function loadSuppliers() {
    grid.innerHTML = Array(6).fill('<div class="bg-white rounded-xl border border-gray-100 p-5 h-40 skeleton"></div>').join('');
    const qp = new URLSearchParams();
    if (state.q) qp.set('q', state.q);
    if (state.type) qp.set('type', state.type);
    if (state.country) qp.set('country', state.country);
    if (state.verified) qp.set('verified', '1');
    qp.set('page', state.page);

    try {
      const res = await axios.get(`/api/suppliers?${qp.toString()}`);
      const { suppliers, total, total_pages, page } = res.data;
      resultsCount.textContent = `${total} suppliers found`;
      grid.innerHTML = suppliers.length
        ? suppliers.map(supplierCard).join('')
        : `<div class="col-span-full text-center py-20 text-gray-400"><i class="fas fa-store-slash text-4xl mb-3"></i><p>No suppliers found.</p></div>`;
      renderPagination(page, total_pages);
    } catch (err) {
      grid.innerHTML = `<div class="col-span-full text-center py-20 text-red-400">Failed to load suppliers.</div>`;
    }
  }

  function renderPagination(page, totalPages) {
    if (totalPages <= 1) { pagination.innerHTML = ''; return; }
    let html = '';
    const btnClass = (active) => `w-9 h-9 flex items-center justify-center rounded-lg text-sm font-medium transition ${active ? 'bg-brand-500 text-white' : 'bg-white border border-gray-200 text-navy-700 hover:bg-gray-50'}`;
    const start = Math.max(1, page - 2);
    const end = Math.min(totalPages, page + 2);
    for (let i = start; i <= end; i++) html += `<button data-page="${i}" class="${btnClass(i === page)}">${i}</button>`;
    pagination.innerHTML = html;
    pagination.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => { state.page = parseInt(b.dataset.page); loadSuppliers(); window.scrollTo({top:0,behavior:'smooth'}); }));
  }

  document.getElementById('apply-filters')?.addEventListener('click', () => {
    state.q = document.getElementById('filter-search').value;
    state.type = document.getElementById('filter-type').value;
    state.country = document.getElementById('filter-country').value;
    state.verified = document.getElementById('filter-verified').checked ? '1' : '';
    state.page = 1;
    loadSuppliers();
  });

  loadSuppliers();
})();
