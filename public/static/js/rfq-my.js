(function () {
  const list = document.getElementById('my-rfq-list');

  function rfqCard(r) {
    const statusColor = { open: 'bg-emerald-50 text-emerald-600', closed: 'bg-gray-100 text-gray-500', awarded: 'bg-brand-50 text-brand-600' }[r.status] || '';
    return `
    <a href="/rfq/${r.id}" class="block bg-white rounded-xl border border-gray-100 p-5 hover:shadow-cardHover transition">
      <div class="flex items-start justify-between gap-3 mb-2">
        <h3 class="font-semibold text-navy-900">${r.title}</h3>
        <span class="text-xs ${statusColor} px-2 py-1 rounded-full shrink-0 capitalize">${r.status}</span>
      </div>
      <p class="text-sm text-gray-500 line-clamp-2 mb-3">${r.description || 'No additional details provided.'}</p>
      <div class="flex flex-wrap items-center gap-4 text-xs text-gray-400">
        <span><i class="fas fa-cubes mr-1"></i>${r.quantity} ${r.unit}</span>
        ${r.category_name ? `<span><i class="fas fa-tag mr-1"></i>${r.category_name}</span>` : ''}
        <span><i class="fas fa-comment-dots mr-1"></i>${r.quotes_count} quotes received</span>
      </div>
    </a>`;
  }

  async function load() {
    try {
      const res = await axios.get('/api/rfq?mine=1');
      const { rfqs } = res.data;
      list.innerHTML = rfqs.length ? rfqs.map(rfqCard).join('') : `<div class="text-center py-16 text-gray-400"><i class="fas fa-file-invoice text-4xl mb-3"></i><p>You haven't posted any RFQs yet.</p><a href="/rfq" class="text-brand-500 hover:underline mt-2 inline-block">Post your first request</a></div>`;
    } catch (err) {
      if (err.response && err.response.status === 401) window.location.href = '/login?redirect=/rfq/my';
      else list.innerHTML = `<div class="text-center py-16 text-red-400">Failed to load.</div>`;
    }
  }
  load();
})();
