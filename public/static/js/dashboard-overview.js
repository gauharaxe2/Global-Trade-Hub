(function () {
  const container = document.getElementById('dashboard-overview');
  const isSeller = container.dataset.isSeller === '1';

  function statCard(icon, label, value, color) {
    return `
    <div class="bg-white rounded-xl border border-gray-100 p-5">
      <div class="flex items-center justify-between mb-2">
        <div class="w-10 h-10 rounded-lg ${color} flex items-center justify-center"><i class="fas ${icon}"></i></div>
      </div>
      <p class="text-2xl font-bold text-navy-900">${value}</p>
      <p class="text-xs text-gray-400 mt-0.5">${label}</p>
    </div>`;
  }

  async function loadSeller() {
    try {
      const res = await axios.get('/api/dashboard/stats');
      const { supplier, product_count, total_views, order_stats, recent_orders, top_products } = res.data;

      container.innerHTML = `
        <h1 class="font-display font-700 text-xl text-navy-900 mb-1">Welcome back, ${supplier.company_name}</h1>
        <p class="text-sm text-gray-500 mb-6">Here's how your business is performing</p>

        <div class="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
          ${statCard('fa-boxes-stacked', 'Active Products', product_count, 'bg-brand-50 text-brand-500')}
          ${statCard('fa-eye', 'Total Views', total_views, 'bg-navy-50 text-navy-600')}
          ${statCard('fa-box', 'Total Orders', order_stats.total_orders || 0, 'bg-emerald-50 text-emerald-500')}
          ${statCard('fa-sack-dollar', 'Total Revenue', '$' + Number(order_stats.total_revenue || 0).toFixed(2), 'bg-amber-50 text-amber-500')}
        </div>

        <div class="grid lg:grid-cols-[1fr_320px] gap-6">
          <div class="bg-white rounded-xl border border-gray-100 p-5">
            <h3 class="font-semibold text-navy-900 mb-4">Recent Orders</h3>
            <div class="space-y-3">
              ${recent_orders.length ? recent_orders.map((o) => `
                <a href="/orders/${o.id}" class="flex items-center justify-between py-2 border-b border-gray-50 last:border-0 hover:bg-gray-50 -mx-2 px-2 rounded-lg transition">
                  <div>
                    <p class="text-sm font-medium text-navy-800">${o.order_number}</p>
                    <p class="text-xs text-gray-400">${o.buyer_company || o.buyer_name}</p>
                  </div>
                  <div class="text-right">
                    <p class="text-sm font-semibold text-navy-800">$${Number(o.total_amount).toFixed(2)}</p>
                    <p class="text-xs text-gray-400 capitalize">${o.status}</p>
                  </div>
                </a>`).join('') : '<p class="text-gray-400 text-sm text-center py-6">No orders yet</p>'}
            </div>
          </div>

          <div class="bg-white rounded-xl border border-gray-100 p-5">
            <h3 class="font-semibold text-navy-900 mb-4">Top Products</h3>
            <div class="space-y-3">
              ${top_products.length ? top_products.map((p) => `
                <a href="/products/${p.slug}" class="flex items-center gap-3 hover:bg-gray-50 -mx-2 px-2 py-1.5 rounded-lg transition">
                  <img src="${p.main_image || 'https://placehold.co/60x60'}" class="w-10 h-10 rounded-lg object-cover" onerror="this.src='https://placehold.co/60x60'"/>
                  <div class="flex-1 min-w-0">
                    <p class="text-xs font-medium text-navy-800 truncate">${p.title}</p>
                    <p class="text-[11px] text-gray-400">${p.total_orders} orders · ${p.views} views</p>
                  </div>
                </a>`).join('') : '<p class="text-gray-400 text-sm text-center py-6">No products yet</p>'}
            </div>
          </div>
        </div>`;
    } catch (err) {
      container.innerHTML = '<p class="text-red-400 text-center py-16">Failed to load dashboard.</p>';
    }
  }

  async function loadBuyer() {
    try {
      const res = await axios.get('/api/dashboard/buyer-stats');
      const { order_stats, rfq_stats, wishlist_count, recent_orders } = res.data;
      const meRes = await axios.get('/api/auth/me');
      const user = meRes.data.user;

      container.innerHTML = `
        <h1 class="font-display font-700 text-xl text-navy-900 mb-1">Welcome back, ${user.full_name}</h1>
        <p class="text-sm text-gray-500 mb-6">Track your orders, RFQs and wishlist</p>

        <div class="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
          ${statCard('fa-box', 'Total Orders', order_stats.total_orders || 0, 'bg-brand-50 text-brand-500')}
          ${statCard('fa-truck-fast', 'Active Orders', order_stats.active_orders || 0, 'bg-navy-50 text-navy-600')}
          ${statCard('fa-file-invoice', 'Open RFQs', rfq_stats.open_rfqs || 0, 'bg-emerald-50 text-emerald-500')}
          ${statCard('fa-heart', 'Wishlist Items', wishlist_count || 0, 'bg-amber-50 text-amber-500')}
        </div>

        <div class="bg-white rounded-xl border border-gray-100 p-5">
          <h3 class="font-semibold text-navy-900 mb-4">Recent Orders</h3>
          <div class="space-y-3">
            ${recent_orders.length ? recent_orders.map((o) => `
              <a href="/orders/${o.id}" class="flex items-center justify-between py-2 border-b border-gray-50 last:border-0 hover:bg-gray-50 -mx-2 px-2 rounded-lg transition">
                <div>
                  <p class="text-sm font-medium text-navy-800">${o.order_number}</p>
                  <p class="text-xs text-gray-400">${o.supplier_name}</p>
                </div>
                <div class="text-right">
                  <p class="text-sm font-semibold text-navy-800">$${Number(o.total_amount).toFixed(2)}</p>
                  <p class="text-xs text-gray-400 capitalize">${o.status}</p>
                </div>
              </a>`).join('') : `<div class="text-center py-8"><p class="text-gray-400 text-sm mb-2">No orders yet</p><a href="/products" class="text-brand-500 text-sm hover:underline">Start Shopping</a></div>`}
          </div>
        </div>`;
    } catch (err) {
      if (err.response && err.response.status === 401) window.location.href = '/login?redirect=/dashboard';
      else container.innerHTML = '<p class="text-red-400 text-center py-16">Failed to load dashboard.</p>';
    }
  }

  if (isSeller) loadSeller(); else loadBuyer();
})();
