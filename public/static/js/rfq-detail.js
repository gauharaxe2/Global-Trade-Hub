(function () {
  const container = document.getElementById('rfq-detail');
  const rfqId = container.dataset.rfqId;

  function quoteCard(q) {
    return `
    <div class="bg-white rounded-xl border border-gray-100 p-5">
      <div class="flex items-center justify-between mb-2">
        <a href="/suppliers/${q.supplier_slug}" class="font-semibold text-navy-900 hover:text-brand-500 flex items-center gap-1.5">
          ${q.supplier_name} ${q.verified_badge ? '<i class="fas fa-badge-check text-brand-500 text-sm"></i>' : ''}
        </a>
        <span class="text-lg font-bold text-brand-600">$${Number(q.price).toFixed(2)}</span>
      </div>
      <p class="text-sm text-gray-500 mb-2">${q.message || ''}</p>
      <div class="flex items-center gap-4 text-xs text-gray-400">
        <span><i class="fas fa-star text-amber-400 mr-1"></i>${Number(q.rating).toFixed(1)}</span>
        <span><i class="fas fa-location-dot mr-1"></i>${q.supplier_country}</span>
        ${q.lead_time ? `<span><i class="fas fa-clock mr-1"></i>${q.lead_time}</span>` : ''}
      </div>
    </div>`;
  }

  async function load() {
    container.innerHTML = '<div class="skeleton h-40 rounded-xl"></div>';
    try {
      const res = await axios.get(`/api/rfq/${rfqId}`);
      const { rfq, quotes } = res.data;
      container.innerHTML = `
        <div class="bg-white rounded-xl border border-gray-100 p-6 mb-6">
          <div class="flex items-start justify-between gap-3 mb-3">
            <h1 class="font-display font-700 text-xl text-navy-900">${rfq.title}</h1>
            <span class="text-xs bg-emerald-50 text-emerald-600 px-2 py-1 rounded-full capitalize">${rfq.status}</span>
          </div>
          <p class="text-sm text-gray-600 mb-4">${rfq.description || 'No description provided.'}</p>
          <div class="grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
            <div><p class="text-gray-400 text-xs">Quantity</p><p class="font-medium text-navy-800">${rfq.quantity} ${rfq.unit}</p></div>
            <div><p class="text-gray-400 text-xs">Target Price</p><p class="font-medium text-navy-800">${rfq.target_price ? '$'+Number(rfq.target_price).toFixed(2) : '—'}</p></div>
            <div><p class="text-gray-400 text-xs">Destination</p><p class="font-medium text-navy-800">${rfq.destination_country || '—'}</p></div>
            <div><p class="text-gray-400 text-xs">Category</p><p class="font-medium text-navy-800">${rfq.category_name || '—'}</p></div>
          </div>
          <div class="mt-4 pt-4 border-t border-gray-50 text-sm text-gray-400">
            Posted by <span class="text-navy-700 font-medium">${rfq.buyer_company || rfq.buyer_name}</span> · ${rfq.buyer_country || ''}
          </div>
        </div>

        <div id="quote-form-section"></div>

        <h2 class="font-display font-700 text-lg text-navy-900 mb-4">Quotes Received (${quotes.length})</h2>
        <div class="space-y-4">
          ${quotes.length ? quotes.map(quoteCard).join('') : '<p class="text-gray-400 text-sm">No quotes yet.</p>'}
        </div>
      `;

      const meRes = await axios.get('/api/auth/me');
      const user = meRes.data.user;
      if (user && ['manufacturer', 'wholesaler'].includes(user.role) && rfq.status === 'open') {
        document.getElementById('quote-form-section').innerHTML = `
          <div class="bg-white rounded-xl border border-gray-100 p-6 mb-6">
            <h3 class="font-semibold text-navy-900 mb-4">Submit Your Quote</h3>
            <form id="quote-form" class="grid sm:grid-cols-3 gap-3">
              <input name="price" type="number" step="0.01" required placeholder="Your Price ($)" class="border border-gray-200 rounded-lg px-3 py-2.5 text-sm" />
              <input name="lead_time" type="text" placeholder="Lead time e.g. 15 days" class="border border-gray-200 rounded-lg px-3 py-2.5 text-sm" />
              <button type="submit" class="bg-brand-500 hover:bg-brand-600 text-white font-semibold py-2.5 rounded-lg transition">Submit Quote</button>
              <textarea name="message" placeholder="Message to buyer..." rows="2" class="sm:col-span-3 border border-gray-200 rounded-lg px-3 py-2.5 text-sm"></textarea>
            </form>
          </div>`;
        document.getElementById('quote-form')?.addEventListener('submit', async (e) => {
          e.preventDefault();
          const fd = new FormData(e.target);
          const payload = Object.fromEntries(fd.entries());
          payload.price = parseFloat(payload.price);
          try {
            await axios.post(`/api/rfq/${rfqId}/quotes`, payload);
            GTH.toast('Quote submitted!');
            load();
          } catch (err) {
            GTH.toast(err.response?.data?.error || 'Failed to submit quote', 'error');
          }
        });
      }
    } catch (err) {
      container.innerHTML = '<p class="text-red-400 text-center py-16">Failed to load RFQ details.</p>';
    }
  }
  load();
})();
