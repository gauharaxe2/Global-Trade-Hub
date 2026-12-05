// Multi-Channel Listings Hub (Shopify, eBay, CJdropshipping, WooCommerce)
(function () {
  const tableEl = document.getElementById('listings-table')
  const kpisEl = document.getElementById('listings-kpis')
  if (!tableEl) return

  const composeModal = document.getElementById('compose-modal')
  const composeForm = document.getElementById('compose-form')
  const cmpProduct = document.getElementById('cmp-product')
  const cmpTitle = document.getElementById('cmp-title')
  const cmpDesc = document.getElementById('cmp-desc')
  const cmpCost = document.getElementById('cmp-cost')
  const cmpMarkup = document.getElementById('cmp-markup')
  const cmpPrice = document.getElementById('cmp-price')
  const cmpStores = document.getElementById('cmp-stores')

  let listingsCache = []
  let storesCache = []
  let catalogProducts = []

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

  function platformBadge(platform) {
    const map = {
      shopify: { label: 'Shopify', cls: 'bg-emerald-50 text-emerald-700', icon: 'fa-brands fa-shopify' },
      ebay: { label: 'eBay', cls: 'bg-blue-50 text-blue-700', icon: 'fa-brands fa-ebay' },
      cjdropshipping: { label: 'CJdropshipping', cls: 'bg-orange-50 text-orange-700', icon: 'fa-solid fa-boxes-packing' },
      woocommerce: { label: 'WooCommerce', cls: 'bg-purple-50 text-purple-700', icon: 'fa-brands fa-wordpress' },
    }
    const m = map[platform] || { label: platform || 'Store', cls: 'bg-gray-100 text-gray-700', icon: 'fas fa-store' }
    return `<span class="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded ${m.cls}"><i class="${m.icon}"></i>${esc(m.label)}</span>`
  }

  function renderKpis() {
    const total = listingsCache.length
    const synced = listingsCache.filter((l) => l.sync_status === 'synced').length
    const pending = listingsCache.filter((l) => l.sync_status === 'pending').length
    const errors = listingsCache.filter((l) => l.sync_status === 'error').length
    kpisEl.innerHTML = `
      <div class="bg-white rounded-xl border border-gray-100 p-3.5">
        <p class="text-[11px] text-gray-400 uppercase font-semibold">Total Mappings</p>
        <p class="text-xl font-display font-700 text-navy-900 mt-0.5">${total}</p>
      </div>
      <div class="bg-white rounded-xl border border-gray-100 p-3.5">
        <p class="text-[11px] text-gray-400 uppercase font-semibold">Synced Live</p>
        <p class="text-xl font-display font-700 text-emerald-600 mt-0.5">${synced}</p>
      </div>
      <div class="bg-white rounded-xl border border-gray-100 p-3.5">
        <p class="text-[11px] text-gray-400 uppercase font-semibold">Pending Queue</p>
        <p class="text-xl font-display font-700 text-amber-600 mt-0.5">${pending}</p>
      </div>
      <div class="bg-white rounded-xl border border-gray-100 p-3.5">
        <p class="text-[11px] text-gray-400 uppercase font-semibold">Sync Errors</p>
        <p class="text-xl font-display font-700 text-red-600 mt-0.5">${errors}</p>
      </div>
    `
  }

  function renderTable() {
    renderKpis()
    const pf = document.getElementById('filter-platform').value
    const sf = document.getElementById('filter-status').value
    const q = document.getElementById('filter-search').value.trim().toLowerCase()

    const filtered = listingsCache.filter((l) => {
      if (pf && l.platform !== pf) return false
      if (sf && l.sync_status !== sf) return false
      if (q && !String(l.product_title).toLowerCase().includes(q) && !String(l.store_name).toLowerCase().includes(q)) return false
      return true
    })

    if (!filtered.length) {
      tableEl.innerHTML = `
        <div class="p-12 text-center">
          <i class="fas fa-tags text-4xl text-gray-200 mb-3"></i>
          <h3 class="font-semibold text-navy-800 text-sm">${listingsCache.length ? 'No listings match your filter' : 'No multi-channel listings yet'}</h3>
          <p class="text-xs text-gray-500 mt-1">Push any product directly to Shopify, eBay, or CJdropshipping, or import existing listings from Connected Stores.</p>
        </div>`
      return
    }

    tableEl.innerHTML = `
      <div class="overflow-x-auto">
        <table class="w-full text-sm">
          <thead class="bg-slate-50 text-left text-xs text-gray-500 border-b border-gray-100">
            <tr>
              <th class="px-4 py-3 font-semibold">Product</th>
              <th class="px-4 py-3 font-semibold">Channel / Store</th>
              <th class="px-4 py-3 font-semibold">Listed Price</th>
              <th class="px-4 py-3 font-semibold">Status</th>
              <th class="px-4 py-3 font-semibold text-right">Actions</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-gray-100">
            ${filtered
              .map((l) => {
                const img = l.main_image
                  ? `<img src="${esc(l.main_image)}" alt="" class="w-10 h-10 rounded-lg object-cover border border-gray-100 shrink-0" />`
                  : `<div class="w-10 h-10 rounded-lg bg-slate-100 flex items-center justify-center text-gray-400 shrink-0"><i class="fas fa-box"></i></div>`
                const statusBadge =
                  l.sync_status === 'synced'
                    ? '<span class="text-xs font-semibold px-2 py-0.5 rounded bg-emerald-50 text-emerald-700">Synced</span>'
                    : l.sync_status === 'error'
                      ? '<span class="text-xs font-semibold px-2 py-0.5 rounded bg-red-50 text-red-600">Error</span>'
                      : '<span class="text-xs font-semibold px-2 py-0.5 rounded bg-amber-50 text-amber-700">Pending</span>'
                const extLink =
                  l.external_url && /^https?:\/\//i.test(l.external_url)
                    ? `<a href="${esc(l.external_url)}" target="_blank" rel="noopener noreferrer" class="text-[11px] text-brand-600 hover:underline ml-1"><i class="fas fa-arrow-up-right-from-square"></i></a>`
                    : ''
                return `
                  <tr class="hover:bg-slate-50/60">
                    <td class="px-4 py-3">
                      <div class="flex items-center gap-3 min-w-[210px]">
                        ${img}
                        <div class="min-w-0">
                          ${
                            l.product_slug
                              ? `<a href="/product/${esc(l.product_slug)}" class="font-medium text-navy-900 hover:text-brand-600 line-clamp-1">${esc(l.product_title)}</a>`
                              : `<p class="font-medium text-navy-900 line-clamp-1">${esc(l.product_title)}</p>`
                          }
                          ${l.external_id ? `<p class="text-[11px] text-gray-400">Ext ID: ${esc(l.external_id)}${extLink}</p>` : ''}
                        </div>
                      </div>
                    </td>
                    <td class="px-4 py-3 whitespace-nowrap">
                      ${platformBadge(l.platform)}
                      <p class="text-xs text-gray-500 mt-0.5">${esc(l.store_name)}</p>
                    </td>
                    <td class="px-4 py-3 whitespace-nowrap">
                      <div class="flex items-center gap-1">
                        <span class="text-gray-400 text-xs">$</span>
                        <input type="number" step="0.01" min="0" value="${Number(l.listed_price || 0).toFixed(2)}" data-price-id="${esc(l.id)}" class="w-20 border border-gray-200 rounded px-2 py-1 text-xs font-semibold text-navy-900" />
                      </div>
                    </td>
                    <td class="px-4 py-3">
                      ${statusBadge}
                      ${l.error_message ? `<p class="text-[11px] text-red-500 mt-1 max-w-[240px] line-clamp-2" title="${esc(l.error_message)}">${esc(l.error_message)}</p>` : ''}
                    </td>
                    <td class="px-4 py-3 text-right whitespace-nowrap space-x-1">
                      <button type="button" data-sync-id="${esc(l.id)}" class="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-gray-200 text-navy-700 hover:bg-gray-50 transition">
                        <i class="fas fa-rotate mr-1"></i>${l.sync_status === 'synced' ? 'Re-Sync' : 'Sync'}
                      </button>
                      <button type="button" data-del-id="${esc(l.id)}" class="px-2 py-1.5 text-xs rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50 transition">
                        <i class="fas fa-trash"></i>
                      </button>
                    </td>
                  </tr>`
              })
              .join('')}
          </tbody>
        </table>
      </div>`

    tableEl.querySelectorAll('[data-price-id]').forEach((inp) => {
      inp.addEventListener('change', async () => {
        const res = await fetch(`/api/listings/${encodeURIComponent(inp.dataset.priceId)}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ listed_price: parseFloat(inp.value || '0') }),
        })
        if (res.ok) toast('Listed price updated.', 'success')
        else toast('Failed to update price.', 'error')
      })
    })
    tableEl.querySelectorAll('[data-sync-id]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        btn.disabled = true
        const prev = btn.innerHTML
        btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i>'
        try {
          const res = await fetch(`/api/listings/${encodeURIComponent(btn.dataset.syncId)}/sync`, { method: 'POST' })
          const data = await res.json()
          toast(data.result?.message || (res.ok ? 'Synced!' : 'Sync failed'), res.ok ? 'success' : 'error')
          loadListings()
        } finally {
          btn.disabled = false
          btn.innerHTML = prev
        }
      })
    })
    tableEl.querySelectorAll('[data-del-id]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (!confirm('Remove this listing mapping?')) return
        const res = await fetch(`/api/listings/${encodeURIComponent(btn.dataset.delId)}`, { method: 'DELETE' })
        if (res.ok) {
          toast('Listing removed.', 'success')
          loadListings()
        }
      })
    })
  }

  function updateComposeProfit() {
    const cost = parseFloat(cmpCost.value || '0')
    const price = parseFloat(cmpPrice.value || '0')
    const note = document.getElementById('cmp-profit-note')
    if (!(price > 0)) {
      note.textContent = ''
      return
    }
    const gross = price - cost
    const ebayFee = price * 0.1325 + 0.3
    const shpFee = price * 0.029 + 0.3
    note.textContent = `Est. Net Profit → Shopify: $${(gross - shpFee).toFixed(2)} · eBay: $${(gross - ebayFee).toFixed(2)} · CJ/Direct: $${gross.toFixed(2)}`
  }

  function updateComposeCharCount() {
    const len = cmpTitle.value.trim().length
    const el = document.getElementById('cmp-title-count')
    el.textContent = `${len} chars (eBay max 80 · Shopify max 255 · CJ max 200)`
    el.className = `text-[11px] mt-1 ${len > 80 ? 'text-amber-600' : 'text-gray-400'}`
  }

  function fillComposeFromProduct(productId) {
    const p = catalogProducts.find((x) => String(x.id) === String(productId))
    if (!p) return
    cmpTitle.value = p.title || ''
    cmpDesc.value = p.description || ''
    const cost = Number(p.price_min || 0)
    cmpCost.value = cost.toFixed(2)
    const markup = parseFloat(cmpMarkup.value || '40')
    cmpPrice.value = (Math.round(cost * (1 + markup / 100) * 100) / 100).toFixed(2)
    updateComposeCharCount()
    updateComposeProfit()
  }

  async function openComposeModal() {
    if (!catalogProducts.length) {
      const [ownRes, pubRes] = await Promise.all([
        fetch('/api/dashboard/products').then((r) => (r.ok ? r.json() : { products: [] })).catch(() => ({ products: [] })),
        fetch('/api/products?limit=40').then((r) => (r.ok ? r.json() : { products: [] })).catch(() => ({ products: [] })),
      ])
      const map = new Map()
      for (const p of ownRes.products || []) map.set(String(p.id), { ...p, _own: true })
      for (const p of pubRes.products || []) if (!map.has(String(p.id))) map.set(String(p.id), p)
      catalogProducts = Array.from(map.values())
    }

    cmpProduct.innerHTML = catalogProducts
      .map((p) => `<option value="${esc(p.id)}">${p._own ? '[My Product] ' : ''}${esc(p.title)} ($${Number(p.price_min || 0).toFixed(2)})</option>`)
      .join('')
    if (catalogProducts.length) fillComposeFromProduct(catalogProducts[0].id)

    if (!storesCache.length) {
      cmpStores.innerHTML = `<p class="text-xs text-gray-500">No stores connected yet. <a href="/dashboard/stores" class="text-brand-600 underline font-medium">Connect Shopify, eBay, or CJdropshipping</a> first.</p>`
    } else {
      cmpStores.innerHTML = storesCache
        .map(
          (s) => `
          <label class="flex items-center justify-between gap-2 p-2.5 rounded-lg border ${s.live ? 'border-gray-200 hover:border-brand-300 cursor-pointer' : 'border-gray-100 opacity-50'}">
            <span class="flex items-center gap-2 text-xs font-medium text-navy-800">
              <input type="checkbox" name="cmp_store_ids" value="${esc(s.id)}" ${s.live ? '' : 'disabled'} class="rounded text-brand-500" />
              ${platformBadge(s.platform)}
              <span>${esc(s.store_name)}</span>
            </span>
            <span class="text-[10px] ${s.has_session_creds ? 'text-emerald-600' : 'text-amber-600'}">${s.live ? (s.has_session_creds ? 'Ready' : 'Token needed') : 'Soon'}</span>
          </label>`
        )
        .join('')
    }

    composeModal.classList.remove('hidden')
  }

  async function submitCompose(pushNow) {
    const storeIds = Array.from(composeForm.querySelectorAll('input[name="cmp_store_ids"]:checked')).map((el) => el.value)
    if (!storeIds.length) return toast('Select at least one connected store.', 'error')

    const btn = pushNow ? document.getElementById('cmp-push-btn') : document.getElementById('cmp-queue-btn')
    const prev = btn.textContent
    btn.disabled = true
    btn.textContent = pushNow ? 'Pushing...' : 'Saving...'
    try {
      const res = await fetch('/api/listings/push', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          product_id: cmpProduct.value,
          store_connection_ids: storeIds,
          custom_title: cmpTitle.value.trim(),
          custom_description: cmpDesc.value.trim(),
          listed_price: parseFloat(cmpPrice.value || '0'),
          quantity: parseInt(document.getElementById('cmp-qty').value || '50', 10),
          push_now: pushNow,
        }),
      })
      const data = await res.json()
      if (!res.ok) return toast(data.error || 'Failed to push listing', 'error')

      if (data.synced > 0) {
        toast(`Pushed live to ${data.synced} store(s)${data.failed ? `, ${data.failed} failed` : ''}!`, data.failed ? 'error' : 'success')
      } else if (data.queued > 0) {
        toast(`Queued for ${data.queued} store(s).`, 'success')
      } else {
        toast(data.results?.[0]?.message || 'Push failed — check token in Connected Stores.', 'error')
      }
      composeModal.classList.add('hidden')
      loadListings()
    } finally {
      btn.disabled = false
      btn.textContent = prev
    }
  }

  async function loadListings() {
    tableEl.innerHTML = '<div class="p-10 text-center text-gray-400 text-sm"><i class="fas fa-spinner fa-spin mr-2"></i>Loading listings...</div>'
    const [listRes, storeRes] = await Promise.all([
      fetch('/api/listings').then((r) => r.json()).catch(() => ({ listings: [] })),
      fetch('/api/stores').then((r) => r.json()).catch(() => ({ stores: [] })),
    ])
    listingsCache = listRes.listings || []
    storesCache = storeRes.stores || []
    renderTable()
  }

  document.getElementById('filter-platform').addEventListener('change', renderTable)
  document.getElementById('filter-status').addEventListener('change', renderTable)
  document.getElementById('filter-search').addEventListener('input', renderTable)
  document.getElementById('open-compose-listing-btn').addEventListener('click', openComposeModal)
  document.getElementById('close-compose-btn').addEventListener('click', () => composeModal.classList.add('hidden'))

  cmpProduct.addEventListener('change', () => fillComposeFromProduct(cmpProduct.value))
  cmpTitle.addEventListener('input', updateComposeCharCount)
  cmpMarkup.addEventListener('input', () => {
    const cost = parseFloat(cmpCost.value || '0')
    const m = parseFloat(cmpMarkup.value || '0')
    cmpPrice.value = (Math.round(cost * (1 + m / 100) * 100) / 100).toFixed(2)
    updateComposeProfit()
  })
  cmpPrice.addEventListener('input', updateComposeProfit)

  document.getElementById('cmp-optimize-btn').addEventListener('click', async () => {
    const res = await fetch('/api/products/optimize', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: cmpTitle.value,
        description: cmpDesc.value,
        platform: 'ebay',
      }),
    })
    const data = await res.json().catch(() => null)
    if (res.ok && data?.optimized) {
      cmpTitle.value = data.optimized.title
      cmpDesc.value = data.optimized.description
      updateComposeCharCount()
      toast('Optimized title & description for eBay (≤80 chars)!', 'success')
    }
  })

  composeForm.addEventListener('submit', (e) => {
    e.preventDefault()
    submitCompose(true)
  })
  document.getElementById('cmp-queue-btn').addEventListener('click', () => submitCompose(false))

  document.getElementById('sync-all-pending-btn').addEventListener('click', async () => {
    const pendingStoreIds = Array.from(
      new Set(
        listingsCache
          .filter((l) => l.sync_status === 'pending' || l.sync_status === 'error')
          .map((l) => String(l.store_connection_id))
      )
    )
    if (!pendingStoreIds.length) return toast('All listings are already synced!', 'success')

    const btn = document.getElementById('sync-all-pending-btn')
    btn.disabled = true
    let totalSynced = 0
    let totalFailed = 0
    try {
      for (const sid of pendingStoreIds) {
        const res = await fetch(`/api/stores/${encodeURIComponent(sid)}/sync`, { method: 'POST' })
        const data = await res.json().catch(() => ({}))
        totalSynced += Number(data.synced || 0)
        totalFailed += Number(data.failed || 0)
      }
      toast(`Synced ${totalSynced} listing(s)${totalFailed ? `, ${totalFailed} failed` : ''}.`, totalFailed ? 'error' : 'success')
      loadListings()
    } finally {
      btn.disabled = false
    }
  })

  loadListings()
})()
