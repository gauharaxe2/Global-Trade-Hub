(function () {
  const list = document.getElementById('seller-rfq-list');

  function card(r) {
    return `
    <div class="bg-white rounded-xl border border-gray-100 p-5">
      <div class="flex items-start justify-between gap-3 mb-2">
        <a href="/rfq/${r.id}" class="font-semibold text-navy-900 hover:text-brand-500">${r.title}</a>
        <span class="text-xs bg-emerald-50 text-emerald-600 px-2 py-1 rounded-full shrink-0">Open</span>
      </div>
      <p class="text-sm text-gray-500 line-clamp-2 mb-3">${r.description || ''}</p>
      <div class="flex flex-wrap items-center gap-4 text-xs text-gray-400 mb-3">
        <span><i class="fas fa-cubes mr-1"></i>${r.quantity} ${r.unit}</span>
        ${r.category_name ? `<span><i class="fas fa-tag mr-1"></i>${r.category_name}</span>` : ''}
        ${r.destination_country ? `<span><i class="fas fa-location-dot mr-1"></i>${r.destination_country}</span>` : ''}
        <span class="ml-auto">${r.buyer_company || r.buyer_country || ''}</span>
      </div>
      <a href="/rfq/${r.id}" class="text-sm text-brand-500 hover:underline">View & Submit Quote <i class="fas fa-arrow-right ml-1"></i></a>
    </div>`;
  }

  async function load() {
    list.innerHTML = Array(3).fill('<div class="bg-white rounded-xl border border-gray-100 h-32 skeleton"></div>').join('');
    try {
      const res = await axios.get('/api/rfq');
      const { rfqs } = res.data;
      list.innerHTML = rfqs.length ? rfqs.map(card).join('') : `<div class="text-center py-16 text-gray-400"><i class="fas fa-file-invoice text-4xl mb-3"></i><p>No open sourcing requests right now.</p></div>`;
    } catch (err) {
      list.innerHTML = '<p class="text-red-400 text-center py-16">Failed to load requests.</p>';
    }
  }
  load();
})();
