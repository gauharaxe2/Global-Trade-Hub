(function () {
  const table = document.getElementById('seller-orders-table');
  const statusColors = {
    pending: 'bg-amber-50 text-amber-600', confirmed: 'bg-blue-50 text-blue-600', processing: 'bg-indigo-50 text-indigo-600',
    shipped: 'bg-purple-50 text-purple-600', delivered: 'bg-emerald-50 text-emerald-600', cancelled: 'bg-red-50 text-red-600'
  };
  const statuses = ['pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled'];

  function row(o) {
    return `
    <tr class="border-b border-gray-50 last:border-0 hover:bg-gray-50/50">
      <td class="py-3 px-4"><a href="/orders/${o.id}" class="text-sm font-medium text-navy-800 hover:text-brand-500">${o.order_number}</a></td>
      <td class="py-3 px-4 text-sm text-gray-600">${o.buyer_company || o.buyer_name}</td>
      <td class="py-3 px-4 text-sm text-navy-700 font-medium">$${Number(o.total_amount).toFixed(2)}</td>
      <td class="py-3 px-4">
        <select data-order-id="${o.id}" class="status-select text-xs border border-gray-200 rounded-lg px-2 py-1.5 capitalize">
          ${statuses.map((s) => `<option value="${s}" ${s === o.status ? 'selected' : ''}>${s}</option>`).join('')}
        </select>
      </td>
      <td class="py-3 px-4 text-xs text-gray-400">${o.created_at}</td>
    </tr>`;
  }

  async function load() {
    table.innerHTML = '<div class="p-8"><div class="skeleton h-40 rounded-lg"></div></div>';
    try {
      const res = await axios.get('/api/orders');
      const { orders } = res.data;
      if (!orders.length) {
        table.innerHTML = `<div class="text-center py-16 text-gray-400"><i class="fas fa-box-open text-4xl mb-3"></i><p>No orders received yet.</p></div>`;
        return;
      }
      table.innerHTML = `
        <table class="w-full">
          <thead class="bg-gray-50 text-left text-xs text-gray-500">
            <tr><th class="py-3 px-4 font-medium">Order #</th><th class="py-3 px-4 font-medium">Buyer</th><th class="py-3 px-4 font-medium">Total</th><th class="py-3 px-4 font-medium">Status</th><th class="py-3 px-4 font-medium">Date</th></tr>
          </thead>
          <tbody>${orders.map(row).join('')}</tbody>
        </table>`;

      table.querySelectorAll('.status-select').forEach((sel) => {
        sel.addEventListener('change', async () => {
          try {
            await axios.put(`/api/orders/${sel.dataset.orderId}/status`, { status: sel.value });
            GTH.toast('Order status updated');
          } catch (err) {
            GTH.toast('Failed to update status', 'error');
          }
        });
      });
    } catch (err) {
      table.innerHTML = '<p class="text-red-400 text-center py-16">Failed to load orders.</p>';
    }
  }
  load();
})();
