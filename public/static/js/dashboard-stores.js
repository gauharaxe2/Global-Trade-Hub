(function () {
  const list = document.getElementById('stores-list');
  const modal = document.getElementById('store-modal');
  const form = document.getElementById('store-form');
  const platformSelect = document.getElementById('platform-select');
  const platformHelp = document.getElementById('platform-help-text');
  const fieldAccessToken = document.getElementById('field-access-token');
  const fieldApiKeys = document.getElementById('field-api-keys');

  let platformsMeta = {};
  let storesCache = [];

  async function loadPlatforms() {
    try {
      const res = await axios.get('/api/stores/platforms');
      platformsMeta = {};
      platformSelect.innerHTML = res.data.platforms.map((p) => {
        platformsMeta[p.key] = p;
        return `<option value="${p.key}">${p.name}${p.live ? '' : ' (Coming Soon)'}</option>`;
      }).join('');
      updatePlatformHelp();
    } catch (e) {}
  }

  function updatePlatformHelp() {
    const meta = platformsMeta[platformSelect.value];
    platformHelp.textContent = meta ? meta.helpText : '';
    if (meta && meta.key === 'woocommerce') {
      fieldAccessToken.classList.add('hidden');
      fieldApiKeys.classList.remove('hidden');
    } else if (meta && meta.key === 'shopify') {
      fieldAccessToken.classList.remove('hidden');
      fieldApiKeys.classList.add('hidden');
    } else {
      fieldAccessToken.classList.remove('hidden');
      fieldApiKeys.classList.remove('hidden');
    }
  }

  platformSelect?.addEventListener('change', updatePlatformHelp);

  function platformIcon(platform) {
    const meta = platformsMeta[platform];
    return meta ? meta.icon : 'fas fa-plug';
  }

  function statusBadge(status) {
    const colors = {
      connected: 'bg-emerald-50 text-emerald-600',
      error: 'bg-red-50 text-red-500',
      disconnected: 'bg-gray-100 text-gray-500'
    };
    return `<span class="text-xs px-2 py-1 rounded-full capitalize ${colors[status] || 'bg-gray-100 text-gray-500'}">${status}</span>`;
  }

  function storeCard(s) {
    const meta = platformsMeta[s.platform] || { name: s.platform, live: false };
    return `
    <div class="bg-white rounded-xl border border-gray-100 p-5">
      <div class="flex items-start justify-between mb-3">
        <div class="flex items-center gap-3">
          <div class="w-11 h-11 rounded-lg bg-navy-50 flex items-center justify-center text-navy-700 text-lg"><i class="${platformIcon(s.platform)}"></i></div>
          <div>
            <p class="font-medium text-navy-900">${s.store_name}</p>
            <p class="text-xs text-gray-400">${meta.name}${!meta.live ? ' · Coming Soon' : ''}</p>
          </div>
        </div>
        ${statusBadge(s.status)}
      </div>
      ${s.store_url ? `<p class="text-xs text-gray-400 truncate mb-2"><i class="fas fa-link mr-1"></i>${s.store_url}</p>` : ''}
      <p class="text-xs text-gray-500 mb-3 line-clamp-2">${s.last_sync_result || 'Not synced yet.'}</p>
      <div class="flex items-center justify-between text-xs text-gray-400 mb-4">
        <span><i class="fas fa-box mr-1"></i>${s.products_synced_count || 0} synced</span>
        <span>${s.last_synced_at ? GTH.timeAgo(s.last_synced_at) : 'Never synced'}</span>
      </div>
      <div class="flex gap-2">
        <button data-test-id="${s.id}" class="flex-1 text-xs font-medium border border-gray-200 hover:bg-gray-50 text-navy-700 py-2 rounded-lg transition"><i class="fas fa-plug-circle-check mr-1"></i>Test</button>
        <button data-sync-id="${s.id}" class="flex-1 text-xs font-medium border border-gray-200 hover:bg-gray-50 text-navy-700 py-2 rounded-lg transition"><i class="fas fa-sync mr-1"></i>Sync Now</button>
        <button data-delete-id="${s.id}" class="text-xs font-medium border border-red-100 text-red-500 hover:bg-red-50 px-3 py-2 rounded-lg transition"><i class="fas fa-trash"></i></button>
      </div>
    </div>`;
  }

  async function loadStores() {
    list.innerHTML = '<div class="skeleton h-32 rounded-xl"></div><div class="skeleton h-32 rounded-xl"></div>';
    try {
      const res = await axios.get('/api/stores');
      storesCache = res.data.stores;
      if (!storesCache.length) {
        list.innerHTML = `<div class="col-span-full text-center py-16 text-gray-400">
          <i class="fas fa-plug text-4xl mb-3"></i>
          <p>No stores connected yet.</p>
          <p class="text-sm mt-1">Click "Connect Store" to link Shopify, WooCommerce, or other platforms.</p>
        </div>`;
        return;
      }
      list.innerHTML = storesCache.map(storeCard).join('');
      list.querySelectorAll('[data-test-id]').forEach((btn) => btn.addEventListener('click', () => testStore(parseInt(btn.dataset.testId))));
      list.querySelectorAll('[data-sync-id]').forEach((btn) => btn.addEventListener('click', () => syncStore(parseInt(btn.dataset.syncId))));
      list.querySelectorAll('[data-delete-id]').forEach((btn) => btn.addEventListener('click', () => deleteStore(parseInt(btn.dataset.deleteId))));
    } catch (err) {
      list.innerHTML = '<p class="col-span-full text-red-400 text-center py-16">Failed to load stores.</p>';
    }
  }

  async function testStore(id) {
    try {
      const res = await axios.post(`/api/stores/${id}/test`);
      GTH.toast(res.data.connection_test.message, res.data.connection_test.success ? 'success' : 'warning');
      loadStores();
    } catch (err) {
      GTH.toast('Failed to test connection', 'error');
    }
  }

  async function syncStore(id) {
    GTH.toast('Syncing products...', 'info');
    try {
      const res = await axios.post(`/api/stores/${id}/sync`);
      GTH.toast(res.data.summary, res.data.failed ? 'warning' : 'success');
      loadStores();
    } catch (err) {
      GTH.toast(err.response?.data?.error || 'Sync failed', 'error');
    }
  }

  async function deleteStore(id) {
    if (!confirm('Disconnect this store? This will also remove its listings.')) return;
    try {
      await axios.delete(`/api/stores/${id}`);
      GTH.toast('Store disconnected', 'info');
      loadStores();
    } catch (err) {
      GTH.toast('Failed to disconnect store', 'error');
    }
  }

  document.getElementById('new-store-btn')?.addEventListener('click', () => {
    form.reset();
    updatePlatformHelp();
    modal.classList.remove('hidden');
  });
  document.getElementById('close-store-modal-btn')?.addEventListener('click', () => modal.classList.add('hidden'));
  document.getElementById('cancel-store-modal-btn')?.addEventListener('click', () => modal.classList.add('hidden'));

  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    const payload = {
      platform: fd.get('platform'),
      store_name: fd.get('store_name'),
      store_url: fd.get('store_url'),
      access_token: fd.get('access_token'),
      api_key: fd.get('api_key'),
      api_secret: fd.get('api_secret')
    };
    const btn = form.querySelector('button[type="submit"]');
    const original = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Connecting...';
    try {
      const res = await axios.post('/api/stores', payload);
      modal.classList.add('hidden');
      if (res.data.connection_test.success) {
        GTH.toast(res.data.connection_test.message);
      } else {
        GTH.toast(res.data.connection_test.message, 'warning');
      }
      loadStores();
    } catch (err) {
      GTH.toast(err.response?.data?.error || 'Failed to connect store', 'error');
    } finally {
      btn.disabled = false;
      btn.innerHTML = original;
    }
  });

  (async function init() {
    await loadPlatforms();
    loadStores();
  })();
})();
