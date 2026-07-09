(function () {
  const container = document.getElementById('orders-container');

  const statusColors = {
    pending: 'bg-amber-50 text-amber-600', confirmed: 'bg-blue-50 text-blue-600', processing: 'bg-indigo-50 text-indigo-600',
    shipped: 'bg-purple-50 text-purple-600', delivered: 'bg-emerald-50 text-emerald-600', cancelled: 'bg-red-50 text-red-600'
  };

  function row(o) {
    return `
    <a href="/orders/${o.id}" class="block bg-white rounded-xl border border-gray-100 p-5 hover:shadow-cardHover transition">
      <div class="flex items-center justify-between flex-wrap gap-2">
        <div>
          <p class="font-semibold text-navy-900">${o.order_number}</p>
          <p class="text-xs text-gray-400 mt-0.5">${o.supplier_name || o.buyer_company || ''} · ${dayjs(o.created_at).format ? dayjs(o.created_at).format('MMM D, YYYY') : o.created_at}</p>
        </div>
        <div class="flex items-center gap-3">
          <span class="text-xs px-2.5 py-1 rounded-full capitalize ${statusColors[o.status] || 'bg-gray-100 text-gray-500'}">${o.status}</span>
          <span class="font-semibold text-navy-800">$${Number(o.total_amount).toFixed(2)}</span>
          <i class="fas fa-chevron-right text-gray-300"></i>
        </div>
      </div>
    </a>`;
  }

  async function load() {
    container.innerHTML = Array(3).fill('<div class="bg-white rounded-xl border border-gray-100 h-20 skeleton"></div>').join('');
    try {
      const res = await axios.get('/api/orders');
      const { orders } = res.data;
      container.innerHTML = orders.length ? orders.map(row).join('') : `<div class="text-center py-20 text-gray-400"><i class="fas fa-box-open text-4xl mb-3"></i><p>No orders yet.</p><a href="/products" class="text-brand-500 hover:underline mt-2 inline-block">Start shopping</a></div>`;
    } catch (err) {
      if (err.response && err.response.status === 401) window.location.href = '/login?redirect=/orders';
      else container.innerHTML = '<p class="text-red-400 text-center py-16">Failed to load orders.</p>';
    }
  }
  load();
})();
