(function () {
  const list = document.getElementById('rfq-list');

  function rfqCard(r) {
    return `
    <a href="/rfq/${r.id}" class="block bg-white rounded-xl border border-gray-100 p-5 hover:shadow-cardHover transition">
      <div class="flex items-start justify-between gap-3 mb-2">
        <h3 class="font-semibold text-navy-900">${r.title}</h3>
        <span class="text-xs bg-emerald-50 text-emerald-600 px-2 py-1 rounded-full shrink-0">Open</span>
      </div>
      <p class="text-sm text-gray-500 line-clamp-2 mb-3">${r.description || 'No additional details provided.'}</p>
      <div class="flex flex-wrap items-center gap-4 text-xs text-gray-400">
        <span><i class="fas fa-cubes mr-1"></i>${r.quantity} ${r.unit}</span>
        ${r.category_name ? `<span><i class="fas fa-tag mr-1"></i>${r.category_name}</span>` : ''}
        ${r.destination_country ? `<span><i class="fas fa-location-dot mr-1"></i>${r.destination_country}</span>` : ''}
        <span><i class="fas fa-comment-dots mr-1"></i>${r.quotes_count} quotes</span>
        <span class="ml-auto text-navy-500 font-medium">${r.buyer_company || r.buyer_country || ''}</span>
      </div>
    </a>`;
  }

  async function loadRfqs() {
    list.innerHTML = Array(4).fill('<div class="bg-white rounded-xl border border-gray-100 p-5 h-28 skeleton"></div>').join('');
    try {
      const res = await axios.get('/api/rfq');
      const { rfqs } = res.data;
      list.innerHTML = rfqs.length ? rfqs.map(rfqCard).join('') : `<div class="text-center py-16 text-gray-400"><i class="fas fa-file-invoice text-4xl mb-3"></i><p>No open requests right now.</p></div>`;
    } catch (err) {
      list.innerHTML = `<div class="text-center py-16 text-red-400">Failed to load requests.</div>`;
    }
  }

  document.getElementById('rfq-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.target;
    const fd = new FormData(form);
    const payload = Object.fromEntries(fd.entries());
    if (payload.category_id) payload.category_id = parseInt(payload.category_id);
    if (payload.quantity) payload.quantity = parseInt(payload.quantity);
    if (payload.target_price) payload.target_price = parseFloat(payload.target_price);
    if (payload.budget_max) payload.budget_max = parseFloat(payload.budget_max);

    const btn = form.querySelector('button[type="submit"]');
    const original = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = '<i class="fas fa-spinner fa-spin mr-2"></i>Submitting...';
    try {
      await axios.post('/api/rfq', payload);
      GTH.toast('RFQ posted successfully!');
      form.reset();
      loadRfqs();
    } catch (err) {
      if (err.response && err.response.status === 401) {
        window.location.href = '/login?redirect=/rfq';
      } else {
        GTH.toast(err.response?.data?.error || 'Failed to post RFQ', 'error');
      }
    } finally {
      btn.disabled = false;
      btn.innerHTML = original;
    }
  });

  loadRfqs();
})();
