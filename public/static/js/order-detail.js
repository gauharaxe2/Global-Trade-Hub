(function () {
  const container = document.getElementById('order-detail');
  const orderId = container.dataset.orderId;

  const statusColors = {
    pending: 'bg-amber-50 text-amber-600', confirmed: 'bg-blue-50 text-blue-600', processing: 'bg-indigo-50 text-indigo-600',
    shipped: 'bg-purple-50 text-purple-600', delivered: 'bg-emerald-50 text-emerald-600', cancelled: 'bg-red-50 text-red-600'
  };
  const steps = ['pending', 'confirmed', 'processing', 'shipped', 'delivered'];

  async function load() {
    container.innerHTML = '<div class="skeleton h-60 rounded-xl"></div>';
    try {
      const res = await axios.get(`/api/orders/${orderId}`);
      const { order, items } = res.data;
      const stepIndex = steps.indexOf(order.status);

      container.innerHTML = `
        <div class="bg-white rounded-xl border border-gray-100 p-6 mb-6">
          <div class="flex items-center justify-between flex-wrap gap-2 mb-6">
            <div>
              <h1 class="font-display font-700 text-xl text-navy-900">${order.order_number}</h1>
              <p class="text-sm text-gray-400">Placed on ${order.created_at}</p>
            </div>
            <span class="text-sm px-3 py-1.5 rounded-full capitalize font-medium ${statusColors[order.status] || 'bg-gray-100'}">${order.status}</span>
          </div>

          ${order.status !== 'cancelled' ? `
          <div class="flex items-center mb-8">
            ${steps.map((s, i) => `
              <div class="flex-1 flex flex-col items-center relative">
                ${i > 0 ? `<div class="absolute h-0.5 ${i <= stepIndex ? 'bg-brand-500' : 'bg-gray-200'} top-4 right-1/2 w-full -z-0"></div>` : ''}
                <div class="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold z-10 ${i <= stepIndex ? 'bg-brand-500 text-white' : 'bg-gray-200 text-gray-400'}">
                  ${i < stepIndex ? '<i class="fas fa-check"></i>' : i + 1}
                </div>
                <span class="text-[10px] mt-2 capitalize text-gray-500">${s}</span>
              </div>`).join('')}
          </div>` : ''}

          <div class="grid sm:grid-cols-2 gap-6 text-sm mb-6">
            <div>
              <h4 class="font-medium text-navy-700 mb-2">Shipping Address</h4>
              <p class="text-gray-500">${order.shipping_address || '—'}</p>
              <p class="text-gray-500">${order.shipping_country || ''}</p>
            </div>
            <div>
              <h4 class="font-medium text-navy-700 mb-2">Order Info</h4>
              <p class="text-gray-500">Payment: ${order.payment_method || '—'} (${order.payment_status})</p>
              <p class="text-gray-500">Incoterm: ${order.incoterm}</p>
              ${order.tracking_number ? `<p class="text-gray-500">Tracking: ${order.tracking_number}</p>` : ''}
            </div>
          </div>

          <h4 class="font-medium text-navy-700 mb-3">Items</h4>
          <div class="divide-y divide-gray-50">
            ${items.map((i) => `
              <div class="flex items-center gap-3 py-3">
                <img src="${i.product_image || 'https://placehold.co/80x80'}" class="w-14 h-14 rounded-lg object-cover" onerror="this.src='https://placehold.co/80x80'"/>
                <div class="flex-1">
                  <p class="text-sm font-medium text-navy-800">${i.product_title}</p>
                  <p class="text-xs text-gray-400">Qty: ${i.quantity} × $${Number(i.unit_price).toFixed(2)}</p>
                </div>
                <p class="font-semibold text-navy-800">$${Number(i.line_total).toFixed(2)}</p>
              </div>`).join('')}
          </div>

          <div class="border-t border-gray-100 mt-4 pt-4 flex justify-end">
            <div class="w-64 space-y-1 text-sm">
              <div class="flex justify-between"><span class="text-gray-500">Subtotal</span><span>$${Number(order.subtotal).toFixed(2)}</span></div>
              <div class="flex justify-between"><span class="text-gray-500">Shipping</span><span>$${Number(order.shipping_fee).toFixed(2)}</span></div>
              <div class="flex justify-between font-semibold text-navy-900 text-base pt-1 border-t border-gray-100"><span>Total</span><span>$${Number(order.total_amount).toFixed(2)}</span></div>
            </div>
          </div>
        </div>`;
    } catch (err) {
      container.innerHTML = '<p class="text-red-400 text-center py-16">Failed to load order.</p>';
    }
  }
  load();
})();
