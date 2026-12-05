// Connected Stores & Bidirectional Import (Shopify, eBay, CJdropshipping, WooCommerce)
(function () {
  const listEl = document.getElementById('stores-list')
  if (!listEl) return

  const storeModal = document.getElementById('store-modal')
  const storeForm = document.getElementById('store-form')
  const platformSelect = document.getElementById('platform-select')
  const helpTextEl = document.getElementById('platform-help-text')

  const credsModal = document.getElementById('creds-modal')
  const credsForm = document.getElementById('creds-form')

  const importModal = document.getElementById('import-modal')
  const importResultsEl = document.getElementById('import-results-container')
  const importCategoryEl = document.getElementById('import-category')

  let platformsMeta = {}
  let storesCache = []
  let activeImportStore = null
  let remoteProducts = []

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;')
  }

  function toast(msg, type) {
    if (window.showToast) return window.showToast(msg, type)
    console.log(msg)
  }

  function updatePlatformFields(platform) {
    const meta = platformsMeta[platform] || {}
    helpTextEl.textContent = meta.helpText || ''

    const urlWrap = document.getElementById('field-store-url')
    const urlLabel = document.getElementById('label-store-url')
    const urlInput = document.getElementById('sf-store-url')
    const sandboxWrap = document.getElementById('field-ebay-sandbox')
    const tokenWrap = document.getElementById('field-access-token')
    const tokenLabel = document.getElementById('label-access-token')
    const keysWrap = document.getElementById('field-api-keys')
    const keyLabel = document.getElementById('label-api-key')
    const secretLabel = document.getElementById('label-api-secret')
    const nameInput = document.getElementById('sf-store-name')

    urlLabel.textContent = meta.urlLabel || 'Store URL / Domain'
    urlInput.placeholder = meta.urlPlaceholder || 'https://...'
    nameInput.placeholder = `My ${meta.name || 'Store'}`

    sandboxWrap.classList.toggle('hidden', platform !== 'ebay')

    if (platform === 'shopify') {
      urlWrap.classList.remove('hidden')
      tokenWrap.classList.remove('hidden')
      tokenLabel.textContent = 'Shopify Admin API Access Token *'
      keysWrap.classList.add('hidden')
    } else if (platform === 'ebay') {
      urlWrap.classList.remove('hidden')
      tokenWrap.classList.remove('hidden')
      tokenLabel.textContent = 'eBay OAuth User Access Token *'
      keysWrap.classList.add('hidden')
    } else if (platform === 'cjdropshipping') {
      urlWrap.classList.add('hidden')
      tokenWrap.classList.remove('hidden')
      tokenLabel.textContent = 'CJ-Access-Token (direct — or use Email + API Key below)'
      keysWrap.classList.remove('hidden')
      keyLabel.textContent = 'CJ Account Email (optional)'
      secretLabel.textContent = 'CJ Open API Key (optional)'
    } else if (platform === 'woocommerce') {
      urlWrap.classList.remove('hidden')
      tokenWrap.classList.add('hidden')
      keysWrap.classList.remove('hidden')
      keyLabel.textContent = 'Consumer Key *'
      secretLabel.textContent = 'Consumer Secret *'
    } else {
      urlWrap.classList.remove('hidden')
      tokenWrap.classList.remove('hidden')
      tokenLabel.textContent = 'Access Token (optional)'
      keysWrap.classList.remove('hidden')
      keyLabel.textContent = 'API Key (optional)'
      secretLabel.textContent = 'API Secret (optional)'
    }
  }

  function openConnectModal(presetPlatform) {
    storeForm.reset()
    if (presetPlatform && platformsMeta[presetPlatform]) {
      platformSelect.value = presetPlatform
    }
    updatePlatformFields(platformSelect.value)
    storeModal.classList.remove('hidden')
  }

  function openCredsModal(store) {
    credsForm.reset()
    document.getElementById('cf-store-id').value = store.id
    document.getElementById('cf-platform').value = store.platform
    document.getElementById('cf-store-label').textContent = `Refresh in-memory session credentials for ${store.store_name} (${store.platform_name || store.platform}).`

    const tokenWrap = document.getElementById('cf-token-wrap')
    const keysWrap = document.getElementById('cf-keys-wrap')
    const tokenLabel = document.getElementById('cf-token-label')
    const keyLabel = document.getElementById('cf-key-label')
    const secretLabel = document.getElementById('cf-secret-label')

    if (store.platform === 'woocommerce') {
      tokenWrap.classList.add('hidden')
      keysWrap.classList.remove('hidden')
      keyLabel.textContent = 'Consumer Key'
      secretLabel.textContent = 'Consumer Secret'
    } else if (store.platform === 'cjdropshipping') {
      tokenWrap.classList.remove('hidden')
      keysWrap.classList.remove('hidden')
      tokenLabel.textContent = 'CJ-Access-Token (or leave blank & use Email + API Key)'
      keyLabel.textContent = 'CJ Account Email'
      secretLabel.textContent = 'CJ Open API Key'
    } else {
      tokenWrap.classList.remove('hidden')
      keysWrap.classList.add('hidden')
      tokenLabel.textContent = store.platform === 'ebay' ? 'eBay OAuth User Access Token' : 'Shopify Admin API Access Token'
    }

    credsModal.classList.remove('hidden')
  }

  function computePreviewPrice(basePrice) {
    const type = document.getElementById('import-markup-type').value
    const val = parseFloat(document.getElementById('import-markup-val').value || '0')
    const round99 = document.getElementById('import-round-99').checked
    let p = Math.max(0, Number(basePrice || 0))
    if (type === 'percent') p = p * (1 + val / 100)
    else if (type === 'multiplier') p = p * Math.max(0.01, val || 1)
    else p = p + val
    p = Math.max(0, p)
    if (round99 && p >= 1) p = Math.floor(p) + 0.99
    return Math.round(p * 100) / 100
  }

  function updateImportSelectionCount() {
    const boxes = importResultsEl.querySelectorAll('.imp-check:checked')
    document.getElementById('import-selected-count').textContent = `${boxes.length} selected`
    document.getElementById('import-submit-btn').disabled = boxes.length === 0
  }

  function renderRemoteProducts() {
    if (!remoteProducts.length) {
      importResultsEl.innerHTML = `<div class="py-12 text-center text-gray-400 text-sm">No products returned. Try a different search keyword.</div>`
      updateImportSelectionCount()
      return
    }
    importResultsEl.innerHTML = `
      <div class="grid sm:grid-cols-2 gap-3">
        ${remoteProducts
          .map((p, idx) => {
            const newPrice = computePreviewPrice(p.price)
            const img = p.main_image
              ? `<img src="${esc(p.main_image)}" alt="" class="w-16 h-16 rounded-lg object-cover border border-gray-100 shrink-0" />`
              : `<div class="w-16 h-16 rounded-lg bg-slate-100 flex items-center justify-center text-gray-400 shrink-0"><i class="fas fa-image"></i></div>`
            return `
              <label class="flex gap-3 p-3 rounded-xl border border-gray-200 hover:border-brand-300 bg-white cursor-pointer">
                <input type="checkbox" class="imp-check mt-1 rounded text-brand-500" data-idx="${idx}" />
                ${img}
                <div class="min-w-0 flex-1">
                  <p class="text-sm font-medium text-navy-900 line-clamp-2">${esc(p.title)}</p>
                  <div class="flex flex-wrap items-center gap-2 text-xs mt-1">
                    <span class="text-gray-400">Source: $${Number(p.price || 0).toFixed(2)}</span>
                    <span class="font-semibold text-emerald-700 imp-price" data-base="${Number(p.price || 0)}">→ Hub: $${newPrice.toFixed(2)}</span>
                  </div>
                  <p class="text-[11px] text-gray-400 mt-0.5 truncate">SKU: ${esc(p.sku || p.external_id)}${p.category_name ? ` · ${esc(p.category_name)}` : ''}</p>
                </div>
              </label>`
          })
          .join('')}
      </div>`

    importResultsEl.querySelectorAll('.imp-check').forEach((cb) => {
      cb.addEventListener('change', updateImportSelectionCount)
    })
    updateImportSelectionCount()
  }

  async function fetchRemoteProducts() {
    if (!activeImportStore) return
    const q = document.getElementById('import-search-input').value.trim()
    importResultsEl.innerHTML = '<div class="py-12 text-center text-gray-400 text-sm"><i class="fas fa-spinner fa-spin mr-2"></i>Fetching live products from ' + esc(activeImportStore.platform_name || activeImportStore.platform) + '...</div>'
    document.getElementById('import-select-all').checked = false
    remoteProducts = []
    updateImportSelectionCount()

    try {
      const params = new URLSearchParams({ limit: '24' })
      if (q) params.set('q', q)
      const res = await fetch(`/api/stores/${encodeURIComponent(activeImportStore.id)}/remote-products?${params.toString()}`)
      const data = await res.json()
      if (!res.ok || !data.success) {
        importResultsEl.innerHTML = `
          <div class="py-10 px-6 text-center">
            <i class="fas fa-circle-exclamation text-3xl text-amber-500 mb-2"></i>
            <p class="text-sm font-medium text-navy-800">${esc(data.message || data.error || 'Could not fetch products.')}</p>
            ${!data.has_session_creds ? `<button type="button" id="imp-reauth-btn" class="mt-3 bg-brand-500 hover:bg-brand-600 text-white text-xs font-semibold px-4 py-2 rounded-lg">Enter Session Token</button>` : ''}
          </div>`
        const reBtn = document.getElementById('imp-reauth-btn')
        if (reBtn) {
          reBtn.addEventListener('click', () => {
            importModal.classList.add('hidden')
            openCredsModal(activeImportStore)
          })
        }
        return
      }
      remoteProducts = data.products || []
      renderRemoteProducts()
    } catch {
      importResultsEl.innerHTML = '<div class="py-10 text-center text-red-500 text-sm">Network error fetching remote products.</div>'
    }
  }

  function openImportModal(store) {
    activeImportStore = store
    document.getElementById('import-modal-title').textContent = `Import from ${store.store_name} (${store.platform_name || store.platform})`
    document.getElementById('import-search-input').value = ''
    importModal.classList.remove('hidden')
    fetchRemoteProducts()
  }

  function renderStores() {
    if (!storesCache.length) {
      listEl.innerHTML = `
        <div class="md:col-span-2 bg-white rounded-xl border border-dashed border-gray-200 p-10 text-center">
          <i class="fas fa-plug text-3xl text-gray-300 mb-2"></i>
          <h3 class="font-semibold text-navy-800 text-sm">No stores connected yet</h3>
          <p class="text-xs text-gray-500 mt-1">Click any platform card above (Shopify, eBay, or CJdropshipping) to connect your account.</p>
        </div>`
      return
    }

    listEl.innerHTML = storesCache
      .map((s) => {
        const meta = platformsMeta[s.platform] || { name: s.platform, icon: 'fas fa-store', live: false }
        const statusBadge =
          s.status === 'connected'
            ? '<span class="text-[11px] font-semibold px-2 py-0.5 rounded bg-emerald-50 text-emerald-700"><i class="fas fa-check-circle mr-1"></i>Connected</span>'
            : '<span class="text-[11px] font-semibold px-2 py-0.5 rounded bg-amber-50 text-amber-700"><i class="fas fa-exclamation-circle mr-1"></i>' + esc(s.status) + '</span>'
        const credBadge =
          s.live && !s.has_session_creds
            ? '<span class="text-[10px] font-medium px-2 py-0.5 rounded bg-red-50 text-red-600">Token needed</span>'
            : s.live
              ? '<span class="text-[10px] font-medium px-2 py-0.5 rounded bg-slate-100 text-slate-600">Session active</span>'
              : '<span class="text-[10px] font-medium px-2 py-0.5 rounded bg-gray-100 text-gray-500">Coming soon</span>'

        return `
          <div class="bg-white rounded-xl border border-gray-100 p-5 flex flex-col justify-between gap-4">
            <div>
              <div class="flex items-start justify-between gap-2">
                <div class="flex items-center gap-3 min-w-0">
                  <div class="w-11 h-11 rounded-xl bg-slate-100 text-navy-800 flex items-center justify-center text-xl shrink-0">
                    <i class="${esc(meta.icon)}"></i>
                  </div>
                  <div class="min-w-0">
                    <h3 class="font-semibold text-navy-900 truncate">${esc(s.store_name)}</h3>
                    <p class="text-xs text-gray-500 truncate">${esc(meta.name)}${s.store_url ? ` · ${esc(s.store_url)}` : ''}</p>
                  </div>
                </div>
                <div class="flex flex-col items-end gap-1 shrink-0">
                  ${statusBadge}
                  ${credBadge}
                </div>
              </div>
              ${s.last_sync_result ? `<p class="text-xs text-gray-500 bg-slate-50 rounded-lg px-3 py-2 mt-3 border border-slate-100">${esc(s.last_sync_result)}</p>` : ''}
              <p class="text-[11px] text-gray-400 mt-2">Products synced / imported: <strong class="text-navy-700">${Number(s.products_synced_count || 0)}</strong></p>
            </div>
            <div class="flex flex-wrap items-center gap-2 pt-3 border-t border-gray-50">
              ${
                s.live
                  ? `
                <button type="button" data-import-id="${esc(s.id)}" class="flex-1 bg-brand-50 hover:bg-brand-100 text-brand-700 font-semibold text-xs py-2 px-3 rounded-lg transition">
                  <i class="fas fa-cloud-arrow-down mr-1"></i>Import Products
                </button>
                <button type="button" data-sync-id="${esc(s.id)}" class="bg-navy-800 hover:bg-navy-900 text-white font-medium text-xs py-2 px-3 rounded-lg transition">
                  <i class="fas fa-rotate mr-1"></i>Push Sync
                </button>
                <button type="button" data-creds-id="${esc(s.id)}" title="Update Session Token" class="border border-gray-200 hover:bg-gray-50 text-navy-700 text-xs py-2 px-2.5 rounded-lg transition">
                  <i class="fas fa-key"></i>
                </button>
                <button type="button" data-test-id="${esc(s.id)}" title="Test Connection" class="border border-gray-200 hover:bg-gray-50 text-navy-700 text-xs py-2 px-2.5 rounded-lg transition">
                  <i class="fas fa-plug-circle-check"></i>
                </button>`
                  : `<span class="text-xs text-gray-400 flex-1">Saved for record-keeping</span>`
              }
              <button type="button" data-del-id="${esc(s.id)}" title="Disconnect" class="text-gray-400 hover:text-red-600 hover:bg-red-50 text-xs py-2 px-2.5 rounded-lg transition">
                <i class="fas fa-trash"></i>
              </button>
            </div>
          </div>`
      })
      .join('')

    listEl.querySelectorAll('[data-import-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const s = storesCache.find((x) => String(x.id) === btn.dataset.importId)
        if (s) openImportModal(s)
      })
    })
    listEl.querySelectorAll('[data-creds-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const s = storesCache.find((x) => String(x.id) === btn.dataset.credsId)
        if (s) openCredsModal(s)
      })
    })
    listEl.querySelectorAll('[data-test-id]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        btn.disabled = true
        const res = await fetch(`/api/stores/${encodeURIComponent(btn.dataset.testId)}/test`, { method: 'POST' })
        const data = await res.json().catch(() => ({}))
        const ok = data.connection_test?.success
        toast(data.connection_test?.message || 'Test finished', ok ? 'success' : 'error')
        loadStores()
      })
    })
    listEl.querySelectorAll('[data-sync-id]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        btn.disabled = true
        const prev = btn.innerHTML
        btn.innerHTML = '<i class="fas fa-spinner fa-spin mr-1"></i>Syncing...'
        try {
          const res = await fetch(`/api/stores/${encodeURIComponent(btn.dataset.syncId)}/sync`, { method: 'POST' })
          const data = await res.json()
          toast(data.summary || 'Sync complete', data.failed ? 'error' : 'success')
          loadStores()
        } finally {
          btn.disabled = false
          btn.innerHTML = prev
        }
      })
    })
    listEl.querySelectorAll('[data-del-id]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (!confirm('Disconnect this store and remove its listing mappings?')) return
        const res = await fetch(`/api/stores/${encodeURIComponent(btn.dataset.delId)}`, { method: 'DELETE' })
        if (res.ok) {
          toast('Store disconnected.', 'success')
          loadStores()
        }
      })
    })
  }

  async function loadStores() {
    listEl.innerHTML = '<div class="md:col-span-2 p-8 text-center text-gray-400 text-sm"><i class="fas fa-spinner fa-spin mr-2"></i>Loading connected stores...</div>'
    const res = await fetch('/api/stores')
    const data = await res.json().catch(() => ({ stores: [] }))
    storesCache = data.stores || []
    renderStores()

    // Auto-open import modal if navigated via ?import=1 and user has a live store
    const params = new URLSearchParams(window.location.search)
    if (params.get('import') === '1' && storesCache.some((s) => s.live)) {
      const firstLive = storesCache.find((s) => s.live && s.has_session_creds) || storesCache.find((s) => s.live)
      if (firstLive) {
        window.history.replaceState({}, '', '/dashboard/stores')
        openImportModal(firstLive)
      }
    }
  }

  async function init() {
    const [platRes, catRes] = await Promise.all([
      fetch('/api/stores/platforms').then((r) => r.json()).catch(() => ({ platforms: [] })),
      fetch('/api/categories').then((r) => r.json()).catch(() => ({ categories: [] })),
    ])
    const plats = platRes.platforms || []
    platformsMeta = Object.fromEntries(plats.map((p) => [p.key, p]))
    platformSelect.innerHTML = plats
      .map((p) => `<option value="${esc(p.key)}">${esc(p.name)}${p.live ? ' (Live 2-Way)' : ' (Coming Soon)'}</option>`)
      .join('')
    updatePlatformFields(platformSelect.value)

    const cats = catRes.categories || []
    importCategoryEl.innerHTML =
      '<option value="">No category</option>' +
      cats.map((c) => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('')

    loadStores()
  }

  // Events
  document.getElementById('new-store-btn').addEventListener('click', () => openConnectModal())
  document.querySelectorAll('[data-quick-connect]').forEach((btn) => {
    btn.addEventListener('click', () => openConnectModal(btn.dataset.quickConnect))
  })
  platformSelect.addEventListener('change', () => updatePlatformFields(platformSelect.value))
  document.getElementById('close-store-modal-btn').addEventListener('click', () => storeModal.classList.add('hidden'))
  document.getElementById('cancel-store-modal-btn').addEventListener('click', () => storeModal.classList.add('hidden'))

  storeForm.addEventListener('submit', async (e) => {
    e.preventDefault()
    const btn = document.getElementById('store-submit-btn')
    btn.disabled = true
    btn.textContent = 'Testing connection...'
    try {
      const fd = new FormData(storeForm)
      const body = {
        platform: fd.get('platform'),
        store_name: fd.get('store_name'),
        store_url: fd.get('store_url') || undefined,
        access_token: fd.get('access_token') || undefined,
        api_key: fd.get('api_key') || undefined,
        api_secret: fd.get('api_secret') || undefined,
        sandbox: document.getElementById('sf-sandbox').checked,
      }
      const res = await fetch('/api/stores', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const data = await res.json()
      if (!res.ok) return toast(data.error || 'Could not connect store', 'error')

      const ok = data.connection_test?.success
      toast(data.connection_test?.message || 'Store saved.', ok ? 'success' : 'error')
      storeModal.classList.add('hidden')
      loadStores()
    } finally {
      btn.disabled = false
      btn.textContent = 'Test & Connect'
    }
  })

  document.getElementById('close-creds-modal-btn').addEventListener('click', () => credsModal.classList.add('hidden'))
  document.getElementById('cancel-creds-modal-btn').addEventListener('click', () => credsModal.classList.add('hidden'))
  credsForm.addEventListener('submit', async (e) => {
    e.preventDefault()
    const storeId = document.getElementById('cf-store-id').value
    const btn = document.getElementById('cf-submit-btn')
    btn.disabled = true
    btn.textContent = 'Testing...'
    try {
      const res = await fetch(`/api/stores/${encodeURIComponent(storeId)}/credentials`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          access_token: document.getElementById('cf-access-token').value.trim() || undefined,
          api_key: document.getElementById('cf-api-key').value.trim() || undefined,
          api_secret: document.getElementById('cf-api-secret').value.trim() || undefined,
        }),
      })
      const data = await res.json()
      toast(data.connection_test?.message || 'Updated.', data.success ? 'success' : 'error')
      credsModal.classList.add('hidden')
      loadStores()
    } finally {
      btn.disabled = false
      btn.textContent = 'Save & Test'
    }
  })

  document.getElementById('close-import-modal-btn').addEventListener('click', () => importModal.classList.add('hidden'))
  document.getElementById('import-search-btn').addEventListener('click', fetchRemoteProducts)
  document.getElementById('import-search-input').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      fetchRemoteProducts()
    }
  })
  ;['import-markup-type', 'import-markup-val', 'import-round-99'].forEach((id) => {
    document.getElementById(id).addEventListener('input', () => {
      importResultsEl.querySelectorAll('.imp-price').forEach((el) => {
        const next = computePreviewPrice(parseFloat(el.dataset.base || '0'))
        el.textContent = `→ Hub: $${next.toFixed(2)}`
      })
    })
    document.getElementById(id).addEventListener('change', () => {
      importResultsEl.querySelectorAll('.imp-price').forEach((el) => {
        const next = computePreviewPrice(parseFloat(el.dataset.base || '0'))
        el.textContent = `→ Hub: $${next.toFixed(2)}`
      })
    })
  })
  document.getElementById('import-select-all').addEventListener('change', (e) => {
    importResultsEl.querySelectorAll('.imp-check').forEach((cb) => {
      cb.checked = e.target.checked
    })
    updateImportSelectionCount()
  })

  document.getElementById('import-submit-btn').addEventListener('click', async () => {
    if (!activeImportStore) return
    const selected = Array.from(importResultsEl.querySelectorAll('.imp-check:checked'))
      .map((cb) => remoteProducts[parseInt(cb.dataset.idx, 10)])
      .filter(Boolean)
    if (!selected.length) return

    const btn = document.getElementById('import-submit-btn')
    btn.disabled = true
    btn.textContent = `Importing ${selected.length}...`
    try {
      const res = await fetch(`/api/stores/${encodeURIComponent(activeImportStore.id)}/import-products`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          products: selected,
          category_id: importCategoryEl.value || undefined,
          markup_type: document.getElementById('import-markup-type').value,
          markup_value: parseFloat(document.getElementById('import-markup-val').value || '0'),
          round_to_99: document.getElementById('import-round-99').checked,
          status: document.getElementById('import-status').value,
          dropship_available: true,
        }),
      })
      const data = await res.json()
      if (!res.ok) return toast(data.error || 'Import failed', 'error')
      toast(data.message || `Imported ${data.imported_count} product(s)!`, data.failed_count ? 'error' : 'success')
      importModal.classList.add('hidden')
      loadStores()
    } finally {
      btn.disabled = false
      btn.textContent = 'Import Selected'
    }
  })

  init()
})()
