(function () {
  const table = document.getElementById('listings-table');

  function statusBadge(status) {
    const colors = {
      pending: 'bg-amber-50 text-amber-600',
      synced: 'bg-emerald-50 text-emerald-600',
      error: 'bg-red-50 text-red-500',
      removed: 'bg-gray-100 text-gray-500'
    };
    return `<span class="text-xs px-2 py-1 rounded-full capitalize ${colors[status] || 'bg-gray-100 text-gray-500'}">${status}</span>`;
  }

  function row(l) {
    const img = l.main_image || `https://placehold.co/60x60/eef2f9/2f5faa?text=${encodeURIComponent((l.product_title||'P').substring(0,5))}`;
    return `
    <tr class="border-b border-gray-50 last:border-0 hover:bg-gray-50/50">
      <td class="py-3 px-4">
        <div class="flex items-center gap-3">
          <img src="${img}" class="w-10 h-10 rounded-lg object-cover" onerror="this.src='https://placehold.co/60x60'"/>
          <span class="text-sm font-medium text-navy-800 line-clamp-1 max-w-xs">${l.product_title}</span>
        </div>
      </td>
      <td class="py-3 px-4 text-sm text-navy-700">${l.store_name} <span class="text-xs text-gray-400">(${l.platform})</span></td>
      <td class="py-3 px-4 text-sm text-navy-700">$${Number(l.listed_price || 0).toFixed(2)}</td>
      <td class="py-3 px-4">${statusBadge(l.sync_status)}</td>
      <td class="py-3 px-4 text-xs text-gray-400">${l.error_message ? `<span class="text-red-400">${l.error_message}</span>` : (l.external_url ? `<a href="${l.external_url}" target="_blank" class="text-brand-500 hover:underline">View <i class="fas fa-arrow-up-right-from-square text-[10px]"></i></a>` : '—')}</td>
      <td class="py-3 px-4 text-right">
        <button data-delete-id="${l.id}" class="text-navy-500 hover:text-red-500"><i class="fas fa-trash"></i></button>
      </td>
    </tr>`;
  }

  async function load() {
    table.innerHTML = '<div class="p-8"><div class="skeleton h-40 rounded-lg"></div></div>';
    try {
      const res = await axios.get('/api/listings');
      const listings = res.data.listings;
      if (!listings.length) {
        table.innerHTML = `<div class="text-center py-16 text-gray-400">
          <i class="fas fa-tags text-4xl mb-3"></i>
          <p>No listings yet.</p>
          <p class="text-sm mt-1">Connect a store and import products from your <a href="/sourcing" class="text-brand-500 hover:underline">Sourcing List</a> to create listings.</p>
        </div>`;
        return;
      }
      table.innerHTML = `
        <table class="w-full">
          <thead class="bg-gray-50 text-left text-xs text-gray-500">
            <tr><th class="py-3 px-4 font-medium">Product</th><th class="py-3 px-4 font-medium">Store</th><th class="py-3 px-4 font-medium">Price</th><th class="py-3 px-4 font-medium">Status</th><th class="py-3 px-4 font-medium">Details</th><th class="py-3 px-4 font-medium text-right">Actions</th></tr>
          </thead>
          <tbody>${listings.map(row).join('')}</tbody>
        </table>`;
      table.querySelectorAll('[data-delete-id]').forEach((btn) => btn.addEventListener('click', () => deleteListing(parseInt(btn.dataset.deleteId))));
    } catch (err) {
      table.innerHTML = '<p class="text-red-400 text-center py-16">Failed to load listings.</p>';
    }
  }

  async function deleteListing(id) {
    if (!confirm('Remove this listing?')) return;
    try {
      await axios.delete(`/api/listings/${id}`);
      GTH.toast('Listing removed', 'info');
      load();
    } catch (err) {
      GTH.toast('Failed to remove listing', 'error');
    }
  }

  load();
})();
