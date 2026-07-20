(function () {
  const browseGrid = document.getElementById('sourcing-browse-grid');
  const browsePagination = document.getElementById('sourcing-browse-pagination');
  const browsePanel = document.getElementById('sourcing-browse-panel');
  const listPanel = document.getElementById('sourcing-list-panel');
  const listContainer = document.getElementById('sourcing-list-container');
  const tabBrowseBtn = document.getElementById('tab-browse-btn');
  const tabListBtn = document.getElementById('tab-list-btn');
  const countBadge = document.getElementById('sourcing-count-badge');
  const searchInput = document.getElementById('sourcing-search-input');
  const dropshipFilter = document.getElementById('sourcing-dropship-filter');
  const importModal = document.getElementById('sourcing-import-modal');
  const importStoreSelect = document.getElementById('sourcing-import-store-select');
  const importConfirmBtn = document.getElementById('sourcing-import-confirm');
  const noStoresMsg = document.getElementById('sourcing-no-stores-msg');

  let sourcedIds = new Set();
  let browseState = { q: '', dropship: '1', page: 1 };
  let importTargetSourcedId = null;
  let storesCache = [];

  function skeletons(n) {
    return Array(n).fill(0).map(() => `
      <div class="bg-white rounded-xl border border-gray-100 overflow-hidden">
        <div class="skeleton w-full h-40"></div>
        <div class="p-3.5 space-y-2">
          <div class="skeleton h-4 w-full rounded"></div>
          <div class="skeleton h-4 w-2/3 rounded"></div>
        </div>
      </div>`).join('');
  }

  // ---- Tabs ----
  function showTab(tab) {
    if (tab === 'browse') {
      tabBrowseBtn.classList.add('sourcing-tab-active'); tabBrowseBtn.classList.remove('text-gray-500');
      tabListBtn.classList.remove('sourcing-tab-active'); tabListBtn.classList.add('text-gray-500');
      browsePanel.classList.remove('hidden'); listPanel.classList.add('hidden');
    } else {
      tabListBtn.classList.add('sourcing-tab-active'); tabListBtn.classList.remove('text-gray-500');
      tabBrowseBtn.classList.remove('sourcing-tab-active'); tabBrowseBtn.classList.add('text-gray-500');
      listPanel.classList.remove('hidden'); browsePanel.classList.add('hidden');
      loadSourcedList();
    }
  }
  tabBrowseBtn?.addEventListener('click', () => showTab('browse'));
  tabListBtn?.addEventListener('click', () => showTab('list'));

  // ---- Browse panel ----
  function productCardHtml(p) {
    const priceStr = p.price_max && p.price_max > p.price_min
      ? `$${Number(p.price_min).toFixed(2)} - $${Number(p.price_max).toFixed(2)}`
      : `$${Number(p.price_min).toFixed(2)}`;
    const img = p.main_image || `https://placehold.co/400x400/eef2f9/2f5faa?text=${encodeURIComponent((p.title||'Product').substring(0,20))}`;
    const isSourced = sourcedIds.has(p.id);
    return `
    <div class="product-card group bg-white rounded-xl border border-gray-100 hover:shadow-cardHover transition overflow-hidden relative">
      <a href="/products/${p.slug}" target="_blank" class="block relative overflow-hidden">
        <img src="${img}" class="w-full h-40 object-cover group-hover:scale-105 transition duration-300" loading="lazy" onerror="this.src='https://placehold.co/400x400/eef2f9/2f5faa?text=Product'"/>
        ${p.dropship_available ? '<span class="absolute top-2 left-2 bg-emerald-600/90 text-white text-[10px] font-semibold px-2 py-1 rounded"><i class="fas fa-truck-fast mr-1"></i>Dropship</span>' : ''}
      </a>
      <div class="p-3.5">
        <a href="/products/${p.slug}" target="_blank" class="text-sm font-medium text-navy-800 line-clamp-2 mb-1.5 min-h-[2.5rem] block hover:text-brand-500">${p.title}</a>
        <p class="text-brand-600 font-bold text-base">${priceStr}</p>
        <p class="text-xs text-gray-400 mt-0.5 truncate"><i class="fas fa-shop mr-1"></i>${p.supplier_name || ''}</p>
        <button data-source-id="${p.id}" ${isSourced ? 'disabled' : ''} class="w-full mt-3 text-xs font-medium py-2 rounded-lg transition ${isSourced ? 'bg-emerald-50 text-emerald-600' : 'bg-brand-500 hover:bg-brand-600 text-white'}">
          <i class="fas ${isSourced ? 'fa-check' : 'fa-plus'} mr-1"></i>${isSourced ? 'In Sourcing List' : 'Add to Sourcing List'}
        </button>
      </div>
    </div>`;
  }

  async function loadBrowse() {
    browseGrid.innerHTML = skeletons(8);
    const qp = new URLSearchParams();
    if (browseState.q) qp.set('q', browseState.q);
    if (browseState.dropship) qp.set('dropship', '1');
    qp.set('page', browseState.page);
    qp.set('limit', 12);
    try {
      const res = await axios.get(`/api/products?${qp.toString()}`);
      const { products, total_pages, page } = res.data;
      if (!products.length) {
        browseGrid.innerHTML = `<div class="col-span-full text-center py-16 text-gray-400"><i class="fas fa-box-open text-4xl mb-3"></i><p>No products found.</p></div>`;
      } else {
        browseGrid.innerHTML = products.map(productCardHtml).join('');
        browseGrid.querySelectorAll('[data-source-id]').forEach((btn) => btn.addEventListener('click', () => addToSourcing(parseInt(btn.dataset.sourceId), btn)));
      }
      renderBrowsePagination(page, total_pages);
    } catch (err) {
      browseGrid.innerHTML = `<div class="col-span-full text-center py-16 text-red-400">Failed to load products.</div>`;
    }
  }

  function renderBrowsePagination(page, totalPages) {
    if (totalPages <= 1) { browsePagination.innerHTML = ''; return; }
    let html = '';
    const btnClass = (active) => `w-9 h-9 flex items-center justify-center rounded-lg text-sm font-medium transition ${active ? 'bg-brand-500 text-white' : 'bg-white border border-gray-200 text-navy-700 hover:bg-gray-50'}`;
    if (page > 1) html += `<button data-page="${page - 1}" class="${btnClass(false)}"><i class="fas fa-chevron-left"></i></button>`;
    const start = Math.max(1, page - 2);
    const end = Math.min(totalPages, page + 2);
    for (let i = start; i <= end; i++) html += `<button data-page="${i}" class="${btnClass(i === page)}">${i}</button>`;
    if (page < totalPages) html += `<button data-page="${page + 1}" class="${btnClass(false)}"><i class="fas fa-chevron-right"></i></button>`;
    browsePagination.innerHTML = html;
    browsePagination.querySelectorAll('button').forEach((b) => {
      b.addEventListener('click', () => { browseState.page = parseInt(b.dataset.page); loadBrowse(); window.scrollTo({top:0,behavior:'smooth'}); });
    });
  }

  async function addToSourcing(productId, btn) {
    btn.disabled = true;
    btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';
    try {
      await axios.post('/api/sourcing', { product_id: productId });
      sourcedIds.add(productId);
      btn.innerHTML = '<i class="fas fa-check mr-1"></i>In Sourcing List';
      btn.classList.remove('bg-brand-500', 'hover:bg-brand-600', 'text-white');
      btn.classList.add('bg-emerald-50', 'text-emerald-600');
      GTH.toast('Added to your sourcing list!');
      refreshCountBadge();
    } catch (err) {
      if (err.response && err.response.status === 401) {
        window.location.href = '/login?redirect=/sourcing';
        return;
      }
      if (err.response && err.response.status === 409) {
        sourcedIds.add(productId);
        btn.innerHTML = '<i class="fas fa-check mr-1"></i>In Sourcing List';
        btn.classList.remove('bg-brand-500', 'hover:bg-brand-600', 'text-white');
        btn.classList.add('bg-emerald-50', 'text-emerald-600');
      } else {
        GTH.toast('Failed to add to sourcing list', 'error');
        btn.disabled = false;
        btn.innerHTML = '<i class="fas fa-plus mr-1"></i>Add to Sourcing List';
      }
    }
  }

  searchInput?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { browseState.q = searchInput.value.trim(); browseState.page = 1; loadBrowse(); }
  });
  let searchDebounce;
  searchInput?.addEventListener('input', () => {
    clearTimeout(searchDebounce);
    searchDebounce = setTimeout(() => { browseState.q = searchInput.value.trim(); browseState.page = 1; loadBrowse(); }, 400);
  });
  dropshipFilter?.addEventListener('change', () => {
    browseState.dropship = dropshipFilter.checked ? '1' : '';
    browseState.page = 1;
    loadBrowse();
  });

  // ---- My Sourcing List panel ----
  function sourcedRow(s) {
    const img = s.main_image || `https://placehold.co/60x60/eef2f9/2f5faa?text=${encodeURIComponent((s.title||'P').substring(0,5))}`;
    const price = s.custom_price || s.price_min;
    const statusBadge = s.status === 'imported'
      ? '<span class="text-xs px-2 py-1 rounded-full bg-emerald-50 text-emerald-600">Imported</span>'
      : '<span class="text-xs px-2 py-1 rounded-full bg-amber-50 text-amber-600">Saved</span>';
    return `
    <tr class="border-b border-gray-50 last:border-0 hover:bg-gray-50/50">
      <td class="py-3 px-4">
        <div class="flex items-center gap-3">
          <img src="${img}" class="w-10 h-10 rounded-lg object-cover" onerror="this.src='https://placehold.co/60x60'"/>
          <a href="/products/${s.slug}" target="_blank" class="text-sm font-medium text-navy-800 hover:text-brand-500 line-clamp-1 max-w-xs">${s.custom_title || s.title}</a>
        </div>
      </td>
      <td class="py-3 px-4 text-sm text-navy-700">$${Number(price).toFixed(2)}</td>
      <td class="py-3 px-4 text-sm text-gray-500 truncate max-w-[160px]">${s.supplier_name || ''}</td>
      <td class="py-3 px-4">${statusBadge}</td>
      <td class="py-3 px-4 text-right whitespace-nowrap">
        ${s.status !== 'imported' ? `<button data-import-id="${s.id}" class="text-xs font-medium text-brand-600 hover:underline mr-3"><i class="fas fa-file-import mr-1"></i>Import</button>` : ''}
        <button data-remove-id="${s.id}" class="text-navy-500 hover:text-red-500"><i class="fas fa-trash"></i></button>
      </td>
    </tr>`;
  }

  async function loadSourcedList() {
    listContainer.innerHTML = '<div class="p-8"><div class="skeleton h-40 rounded-lg"></div></div>';
    try {
      const res = await axios.get('/api/sourcing');
      const sourced = res.data.sourced;
      sourcedIds = new Set(sourced.map((s) => s.product_id));
      refreshCountBadge(sourced.length);
      if (!sourced.length) {
        listContainer.innerHTML = `<div class="text-center py-16 text-gray-400">
          <i class="fas fa-magnifying-glass-dollar text-4xl mb-3"></i>
          <p>Your sourcing list is empty.</p>
          <p class="text-sm mt-1">Browse products and click "Add to Sourcing List" to start curating products to resell.</p>
        </div>`;
        return;
      }
      listContainer.innerHTML = `
        <table class="w-full">
          <thead class="bg-gray-50 text-left text-xs text-gray-500">
            <tr><th class="py-3 px-4 font-medium">Product</th><th class="py-3 px-4 font-medium">Price</th><th class="py-3 px-4 font-medium">Supplier</th><th class="py-3 px-4 font-medium">Status</th><th class="py-3 px-4 font-medium text-right">Actions</th></tr>
          </thead>
          <tbody>${sourced.map(sourcedRow).join('')}</tbody>
        </table>`;
      listContainer.querySelectorAll('[data-import-id]').forEach((btn) => btn.addEventListener('click', () => openImportModal(parseInt(btn.dataset.importId))));
      listContainer.querySelectorAll('[data-remove-id]').forEach((btn) => btn.addEventListener('click', () => removeSourced(parseInt(btn.dataset.removeId))));
    } catch (err) {
      listContainer.innerHTML = '<p class="text-red-400 text-center py-16">Failed to load your sourcing list.</p>';
    }
  }

  async function removeSourced(id) {
    if (!confirm('Remove this product from your sourcing list?')) return;
    try {
      await axios.delete(`/api/sourcing/${id}`);
      GTH.toast('Removed from sourcing list', 'info');
      loadSourcedList();
      loadBrowse();
    } catch (err) {
      GTH.toast('Failed to remove', 'error');
    }
  }

  async function refreshCountBadge(count) {
    if (count === undefined) {
      try {
        const res = await axios.get('/api/sourcing');
        count = res.data.sourced.length;
      } catch (e) { return; }
    }
    if (count > 0) {
      countBadge.textContent = count;
      countBadge.classList.remove('hidden');
    } else {
      countBadge.classList.add('hidden');
    }
  }

  // ---- Import to store modal ----
  async function openImportModal(sourcedId) {
    importTargetSourcedId = sourcedId;
    try {
      const res = await axios.get('/api/stores');
      storesCache = res.data.stores;
      if (!storesCache.length) {
        importStoreSelect.classList.add('hidden');
        importConfirmBtn.classList.add('hidden');
        noStoresMsg.classList.remove('hidden');
      } else {
        importStoreSelect.classList.remove('hidden');
        importConfirmBtn.classList.remove('hidden');
        noStoresMsg.classList.add('hidden');
        importStoreSelect.innerHTML = storesCache.map((s) => `<option value="${s.id}">${s.store_name} (${s.platform})</option>`).join('');
      }
      importModal.classList.remove('hidden');
    } catch (err) {
      GTH.toast('Failed to load your stores', 'error');
    }
  }

  document.getElementById('sourcing-import-close')?.addEventListener('click', () => importModal.classList.add('hidden'));
  importModal?.addEventListener('click', (e) => { if (e.target === importModal) importModal.classList.add('hidden'); });

  importConfirmBtn?.addEventListener('click', async () => {
    if (!importTargetSourcedId || !importStoreSelect.value) return;
    importConfirmBtn.disabled = true;
    const original = importConfirmBtn.innerHTML;
    importConfirmBtn.innerHTML = '<i class="fas fa-spinner fa-spin mr-2"></i>Importing...';
    try {
      await axios.post(`/api/sourcing/${importTargetSourcedId}/import`, { store_connection_id: parseInt(importStoreSelect.value) });
      GTH.toast('Product imported! It will sync next time you hit "Sync Now" on that store.');
      importModal.classList.add('hidden');
      loadSourcedList();
    } catch (err) {
      GTH.toast(err.response?.data?.error || 'Import failed', 'error');
    } finally {
      importConfirmBtn.disabled = false;
      importConfirmBtn.innerHTML = original;
    }
  });

  // ---- Init ----
  (async function init() {
    try {
      const res = await axios.get('/api/sourcing');
      sourcedIds = new Set(res.data.sourced.map((s) => s.product_id));
      refreshCountBadge(res.data.sourced.length);
    } catch (e) {}
    loadBrowse();
  })();
})();
