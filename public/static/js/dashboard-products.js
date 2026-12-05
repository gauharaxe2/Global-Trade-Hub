// My Products & Optimized Listing Studio (manufacturers, wholesalers, dropshippers)
(function () {
  const tableEl = document.getElementById('products-table')
  const statsEl = document.getElementById('products-stats')
  if (!tableEl) return

  const userRole = tableEl.dataset.userRole || 'wholesaler'
  const modal = document.getElementById('product-modal')
  const form = document.getElementById('product-form')
  const modalTitle = document.getElementById('modal-title')
  const catSelect = document.getElementById('modal-category-select')
  const storesChecklist = document.getElementById('modal-stores-checklist')
  const tiersContainer = document.getElementById('price-tiers-list')

  const pushModal = document.getElementById('push-modal')
  const pushForm = document.getElementById('push-form')

  let productsCache = []
  let categoriesCache = []
  let storesCache = []

  const FEE_MAP = {
    hub: { pct: 0, fixed: 0, label: 'Hub' },
    shopify: { pct: 2.9, fixed: 0.3, label: 'Shopify' },
    ebay: { pct: 13.25, fixed: 0.3, label: 'eBay' },
    cjdropshipping: { pct: 0, fixed: 0, label: 'CJ' },
    woocommerce: { pct: 2.9, fixed: 0.3, label: 'Woo' },
  }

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

  function scoreListingClient(p) {
    const title = String(p.title || '').trim()
    const desc = String(p.description || '').trim()
    const img = String(p.main_image || '').trim()
    const priceMin = Number(p.price_min || 0)
    const priceMax = Number(p.price_max || 0)
    const sku = String(p.model_number || '').trim()
    const origin = String(p.origin_country || '').trim()
    const tags = String(p.tags || '').split(',').map((s) => s.trim()).filter(Boolean)
    const tiers = Number(p.tiers_count || 0)
    const hasCat = Boolean(p.category_id)
    const words = title ? title.split(/\s+/).filter(Boolean).length : 0

    const checks = [
      { label: 'SEO title (25–140 chars, 4+ words)', ok: title.length >= 25 && title.length <= 140 && words >= 4, pts: title.length >= 25 && title.length <= 140 && words >= 4 ? 20 : title.length >= 10 ? 10 : 0 },
      { label: 'Product image URL', ok: /^https?:\/\/.+/i.test(img) || img.startsWith('/'), pts: /^https?:\/\/.+/i.test(img) || img.startsWith('/') ? 20 : 0 },
      { label: 'Detailed description (120+ chars)', ok: desc.length >= 120, pts: desc.length >= 120 ? 20 : desc.length >= 40 ? 10 : 0 },
      { label: 'Valid pricing (> $0)', ok: priceMin > 0 && (priceMax === 0 || priceMax >= priceMin), pts: priceMin > 0 && (priceMax === 0 || priceMax >= priceMin) ? 15 : 0 },
      { label: 'Category assigned', ok: hasCat, pts: hasCat ? 5 : 0 },
      { label: '3+ search tags / keywords', ok: tags.length >= 3, pts: tags.length >= 3 ? 8 : tags.length > 0 ? 4 : 0 },
      { label: 'SKU / model number', ok: sku.length >= 2, pts: sku.length >= 2 ? 5 : 0 },
      { label: 'Origin country', ok: origin.length >= 2, pts: origin.length >= 2 ? 3 : 0 },
      { label: 'Bulk tiers or dropship enabled', ok: tiers >= 2 || Boolean(p.dropship_available), pts: tiers >= 2 || Boolean(p.dropship_available) ? 4 : 0 },
    ]
    const score = Math.min(100, checks.reduce((s, c) => s + c.pts, 0))
    const grade = score >= 85 ? 'Excellent' : score >= 65 ? 'Good' : score >= 45 ? 'Fair' : 'Needs Work'
    return { score, grade, checks }
  }

  function updateQualityMeter() {
    const title = document.getElementById('pf-title').value
    const len = title.trim().length
    const cntEbay = document.getElementById('cnt-ebay')
    const cntShp = document.getElementById('cnt-shopify')
    const cntHub = document.getElementById('cnt-hub')
    cntEbay.textContent = `${len}/80`
    cntEbay.className = len > 80 ? 'text-red-600' : len >= 40 ? 'text-emerald-600' : 'text-navy-700'
    cntShp.textContent = `${len}/70`
    cntShp.className = len > 70 ? 'text-amber-600' : len >= 30 ? 'text-emerald-600' : 'text-navy-700'
    cntHub.textContent = `${len}/200`

    const imgUrl = document.getElementById('pf-image').value.trim()
    const preview = document.getElementById('pf-image-preview')
    if (/^https?:\/\/.+/i.test(imgUrl) || imgUrl.startsWith('/')) {
      preview.innerHTML = `<img src="${esc(imgUrl)}" alt="" class="w-full h-full object-cover" onerror="this.parentElement.innerHTML='<i class=\\'fas fa-triangle-exclamation text-amber-400\\'></i>'" />`
    } else {
      preview.innerHTML = '<i class="fas fa-image"></i>'
    }

    const res = scoreListingClient({
      title,
      description: document.getElementById('pf-description').value,
      main_image: imgUrl,
      price_min: document.getElementById('pf-price-min').value,
      price_max: document.getElementById('pf-price-max').value,
      category_id: catSelect.value,
      model_number: document.getElementById('pf-sku').value,
      origin_country: document.getElementById('pf-origin').value,
      tags: document.getElementById('pf-tags').value,
      dropship_available: document.getElementById('pf-dropship').checked,
      tiers_count: getTiersFromDom().length,
    })

    document.getElementById('quality-score-num').textContent = String(res.score)
    const bar = document.getElementById('quality-score-bar')
    bar.style.width = `${res.score}%`
    bar.className = `h-full transition-all duration-200 ${
      res.score >= 85 ? 'bg-emerald-500' : res.score >= 65 ? 'bg-blue-500' : res.score >= 45 ? 'bg-amber-500' : 'bg-red-400'
    }`
    const badge = document.getElementById('quality-grade-badge')
    badge.textContent = res.grade
    badge.className = `text-xs font-semibold px-2 py-0.5 rounded ${
      res.score >= 85 ? 'bg-emerald-100 text-emerald-700' : res.score >= 65 ? 'bg-blue-100 text-blue-700' : res.score >= 45 ? 'bg-amber-100 text-amber-700' : 'bg-gray-200 text-gray-700'
    }`

    document.getElementById('quality-checks-list').innerHTML = res.checks
      .map(
        (c) => `
        <li class="flex items-start gap-2 ${c.ok ? 'text-emerald-700' : 'text-gray-500'}">
          <i class="fas ${c.ok ? 'fa-circle-check text-emerald-500' : 'fa-circle text-gray-300'} mt-0.5 text-[11px]"></i>
          <span>${esc(c.label)}</span>
        </li>`
      )
      .join('')
  }

  function addTierRow(tier) {
    const row = document.createElement('div')
    row.className = 'grid grid-cols-[1fr_1fr_1fr_auto] gap-2 items-center tier-row'
    row.innerHTML = `
      <input type="number" min="1" placeholder="Min Qty (e.g. 10)" value="${tier?.min_qty ? esc(tier.min_qty) : ''}" class="tier-min bg-white border border-gray-200 rounded px-2.5 py-1.5 text-xs" />
      <input type="number" min="1" placeholder="Max Qty (opt)" value="${tier?.max_qty ? esc(tier.max_qty) : ''}" class="tier-max bg-white border border-gray-200 rounded px-2.5 py-1.5 text-xs" />
      <input type="number" min="0" step="0.01" placeholder="Unit Price ($)" value="${tier?.price !== undefined ? esc(tier.price) : ''}" class="tier-price bg-white border border-gray-200 rounded px-2.5 py-1.5 text-xs" />
      <button type="button" class="remove-tier text-gray-400 hover:text-red-500 px-1.5"><i class="fas fa-trash text-xs"></i></button>
    `
    row.querySelector('.remove-tier').addEventListener('click', () => {
      row.remove()
      updateQualityMeter()
    })
    row.querySelectorAll('input').forEach((inp) => inp.addEventListener('input', updateQualityMeter))
    tiersContainer.appendChild(row)
  }

  function getTiersFromDom() {
    const rows = Array.from(tiersContainer.querySelectorAll('.tier-row'))
    return rows
      .map((r) => ({
        min_qty: parseInt(r.querySelector('.tier-min').value, 10),
        max_qty: r.querySelector('.tier-max').value ? parseInt(r.querySelector('.tier-max').value, 10) : undefined,
        price: parseFloat(r.querySelector('.tier-price').value),
      }))
      .filter((t) => Number.isFinite(t.min_qty) && t.min_qty >= 1 && Number.isFinite(t.price) && t.price >= 0)
  }

  function renderStoresChecklist(targetEl, nameAttr) {
    const liveStores = storesCache.filter((s) => s.live)
    if (!storesCache.length) {
      targetEl.innerHTML = `<p class="text-xs text-gray-500">No external stores connected yet. <a href="/dashboard/stores" class="text-brand-600 font-medium underline">Connect Shopify, eBay, or CJdropshipping</a> to push listings directly.</p>`
      return
    }
    targetEl.innerHTML = storesCache
      .map((s) => {
        const disabled = !s.live
        const warn = s.live && !s.has_session_creds ? ' <span class="text-[10px] text-amber-600">(session token needed to push live)</span>' : ''
        return `
          <label class="flex items-center justify-between gap-2 p-2 rounded-lg border ${disabled ? 'border-gray-100 bg-gray-50 opacity-60' : 'border-gray-200 bg-white hover:border-brand-300 cursor-pointer'}">
            <span class="flex items-center gap-2 text-xs font-medium text-navy-800">
              <input type="checkbox" name="${nameAttr}" value="${esc(s.id)}" ${disabled ? 'disabled' : ''} class="rounded text-brand-500" />
              <span class="capitalize font-semibold">${esc(s.platform_name || s.platform)}</span>
              <span class="text-gray-500">— ${esc(s.store_name)}</span>${warn}
            </span>
            <span class="text-[10px] px-1.5 py-0.5 rounded ${s.status === 'connected' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}">${esc(s.status)}</span>
          </label>`
      })
      .join('')
  }

  function runMarginCalc() {
    const cost = parseFloat(document.getElementById('calc-cost').value || '0')
    const ship = parseFloat(document.getElementById('calc-ship').value || '0')
    const type = document.getElementById('calc-type').value
    const val = parseFloat(document.getElementById('calc-val').value || '0')
    const plat = document.getElementById('calc-platform').value
    const round99 = document.getElementById('calc-99').checked
    const out = document.getElementById('calc-output')

    if (!(cost > 0)) {
      out.textContent = 'Enter unit cost'
      out.dataset.price = ''
      return
    }
    const totalCost = cost + Math.max(0, ship)
    let price = totalCost
    if (type === 'percent') price = totalCost * (1 + val / 100)
    else if (type === 'multiplier') price = totalCost * Math.max(0.01, val)
    else price = totalCost + val
    price = Math.max(0, price)
    if (round99 && price >= 1) price = Math.floor(price) + 0.99
    price = Math.round(price * 100) / 100

    const feeCfg = FEE_MAP[plat] || FEE_MAP.hub
    const fee = Math.round((price * (feeCfg.pct / 100) + feeCfg.fixed) * 100) / 100
    const profit = Math.round((price - totalCost - fee) * 100) / 100
    const margin = price > 0 ? Math.round((profit / price) * 1000) / 10 : 0

    out.dataset.price = price.toFixed(2)
    out.dataset.msrp = (Math.round(price * 1.2 * 100) / 100).toFixed(2)
    out.innerHTML = `Suggested: <strong class="text-navy-900">$${price.toFixed(2)}</strong> · Net: <strong class="${profit >= 0 ? 'text-emerald-600' : 'text-red-600'}">$${profit.toFixed(2)}</strong> (${margin}%)`
  }

  function openModal(product) {
    form.reset()
    tiersContainer.innerHTML = ''
    document.getElementById('optimize-warnings').classList.add('hidden')
    document.getElementById('margin-calc-box').classList.add('hidden')

    if (product) {
      modalTitle.textContent = 'Edit & Optimize Listing'
      form.elements['id'].value = product.id
      document.getElementById('pf-title').value = product.title || ''
      catSelect.value = product.category_id || ''
      document.getElementById('pf-sku').value = product.model_number || ''
      document.getElementById('pf-image').value = product.main_image || ''
      document.getElementById('pf-description').value = product.description || ''
      document.getElementById('pf-tags').value = product.tags || ''
      document.getElementById('pf-price-min').value = product.price_min ?? ''
      document.getElementById('pf-price-max').value = product.price_max ?? ''
      document.getElementById('pf-moq').value = product.min_order_qty || 1
      document.getElementById('pf-unit').value = product.unit || 'piece'
      document.getElementById('pf-origin').value = product.origin_country || ''
      document.getElementById('pf-supply').value = product.supply_ability || ''
      document.getElementById('pf-status').value = product.status || 'active'
      document.getElementById('pf-dropship').checked = Boolean(product.dropship_available)
      document.getElementById('save-product-btn').textContent = 'Update Listing'

      if (product.slug) {
        fetch(`/api/products/${encodeURIComponent(product.slug)}`)
          .then((r) => (r.ok ? r.json() : null))
          .then((data) => {
            if (data && Array.isArray(data.tiers)) {
              tiersContainer.innerHTML = ''
              data.tiers.forEach((t) => addTierRow(t))
              updateQualityMeter()
            }
          })
          .catch(() => {})
      }
    } else {
      modalTitle.textContent = 'Create Optimized Listing'
      form.elements['id'].value = ''
      document.getElementById('pf-dropship').checked = true
      document.getElementById('pf-status').value = 'active'
      document.getElementById('save-product-btn').textContent = 'Publish Listing'
    }

    renderStoresChecklist(storesChecklist, 'push_store_ids')
    updateQualityMeter()
    modal.classList.remove('hidden')
  }

  function closeModal() {
    modal.classList.add('hidden')
  }

  function openPushModal(product) {
    document.getElementById('push-product-id').value = product.id
    document.getElementById('push-product-name').textContent = product.title
    document.getElementById('push-price').value = Number(product.price_min || 0).toFixed(2)
    document.getElementById('push-title').value = product.title || ''
    document.getElementById('push-qty').value = 50
    renderStoresChecklist(document.getElementById('push-stores-list'), 'quick_push_store_ids')
    pushModal.classList.remove('hidden')
  }

  async function executeQuickPush(pushNow) {
    const productId = document.getElementById('push-product-id').value
    const checked = Array.from(pushForm.querySelectorAll('input[name="quick_push_store_ids"]:checked')).map((el) => el.value)
    if (!checked.length) return toast('Select at least one connected store.', 'error')

    const btn = pushNow ? document.getElementById('push-submit-btn') : document.getElementById('push-queue-btn')
    const prev = btn.textContent
    btn.disabled = true
    btn.textContent = pushNow ? 'Pushing...' : 'Queueing...'

    try {
      const res = await fetch('/api/listings/push', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          product_id: productId,
          store_connection_ids: checked,
          listed_price: parseFloat(document.getElementById('push-price').value || '0'),
          custom_title: document.getElementById('push-title').value.trim() || undefined,
          quantity: parseInt(document.getElementById('push-qty').value || '50', 10),
          push_now: pushNow,
        }),
      })
      const data = await res.json()
      if (!res.ok) return toast(data.error || 'Push failed', 'error')

      if (data.synced > 0) {
        toast(`Pushed to ${data.synced} store(s)${data.failed ? `, ${data.failed} failed (see Listings)` : ''}!`, data.failed ? 'error' : 'success')
      } else if (data.queued > 0) {
        toast(`Queued for ${data.queued} store(s). Open Multi-Channel Listings to sync.`, 'success')
      } else {
        const firstErr = data.results?.[0]?.message || 'Check your store session credentials.'
        toast(`Push failed: ${firstErr}`, 'error')
      }
      pushModal.classList.add('hidden')
    } catch {
      toast('Network error while pushing listing.', 'error')
    } finally {
      btn.disabled = false
      btn.textContent = prev
    }
  }

  function renderStats(list) {
    if (!statsEl) return
    const active = list.filter((p) => p.status === 'active').length
    const dropship = list.filter((p) => p.dropship_available).length
    const avgScore = list.length
      ? Math.round(list.reduce((s, p) => s + scoreListingClient(p).score, 0) / list.length)
      : 0

    statsEl.innerHTML = `
      <div class="bg-white rounded-xl border border-gray-100 p-3.5">
        <p class="text-[11px] text-gray-400 uppercase font-semibold">Total Listings</p>
        <p class="text-xl font-display font-700 text-navy-900 mt-0.5">${list.length}</p>
      </div>
      <div class="bg-white rounded-xl border border-gray-100 p-3.5">
        <p class="text-[11px] text-gray-400 uppercase font-semibold">Active on Hub</p>
        <p class="text-xl font-display font-700 text-emerald-600 mt-0.5">${active}</p>
      </div>
      <div class="bg-white rounded-xl border border-gray-100 p-3.5">
        <p class="text-[11px] text-gray-400 uppercase font-semibold">Dropship Ready</p>
        <p class="text-xl font-display font-700 text-blue-600 mt-0.5">${dropship}</p>
      </div>
      <div class="bg-white rounded-xl border border-gray-100 p-3.5">
        <p class="text-[11px] text-gray-400 uppercase font-semibold">Avg Quality Score</p>
        <p class="text-xl font-display font-700 text-brand-600 mt-0.5">${avgScore}<span class="text-xs text-gray-400 font-normal">/100</span></p>
      </div>
    `
  }

  function renderTable() {
    renderStats(productsCache)
    if (!productsCache.length) {
      tableEl.innerHTML = `
        <div class="p-12 text-center">
          <i class="fas fa-boxes-stacked text-4xl text-gray-200 mb-3"></i>
          <h3 class="font-semibold text-navy-800">No products listed yet</h3>
          <p class="text-sm text-gray-500 mt-1 max-w-md mx-auto">Create an SEO-optimized listing or import existing products directly from Shopify, eBay, or CJdropshipping.</p>
          <div class="flex flex-wrap justify-center gap-2 mt-4">
            <button type="button" id="empty-new-btn" class="bg-brand-500 hover:bg-brand-600 text-white text-sm font-medium px-4 py-2 rounded-lg">Create Listing</button>
            <a href="/dashboard/stores?import=1" class="border border-gray-200 text-navy-700 hover:bg-gray-50 text-sm font-medium px-4 py-2 rounded-lg">Import from Store</a>
          </div>
        </div>`
      const emptyBtn = document.getElementById('empty-new-btn')
      if (emptyBtn) emptyBtn.addEventListener('click', () => openModal(null))
      return
    }

    tableEl.innerHTML = `
      <div class="overflow-x-auto">
        <table class="w-full text-sm">
          <thead class="bg-slate-50 text-left text-xs text-gray-500 border-b border-gray-100">
            <tr>
              <th class="px-4 py-3 font-semibold">Product</th>
              <th class="px-4 py-3 font-semibold">Price / MOQ</th>
              <th class="px-4 py-3 font-semibold">Quality</th>
              <th class="px-4 py-3 font-semibold">Status</th>
              <th class="px-4 py-3 font-semibold text-right">Actions</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-gray-100">
            ${productsCache
              .map((p) => {
                const q = scoreListingClient(p)
                const img = p.main_image
                  ? `<img src="${esc(p.main_image)}" alt="" class="w-11 h-11 rounded-lg object-cover border border-gray-100 shrink-0" />`
                  : `<div class="w-11 h-11 rounded-lg bg-slate-100 flex items-center justify-center text-gray-400 shrink-0"><i class="fas fa-box"></i></div>`
                const qColor = q.score >= 85 ? 'text-emerald-700 bg-emerald-50' : q.score >= 65 ? 'text-blue-700 bg-blue-50' : 'text-amber-700 bg-amber-50'
                const sColor = p.status === 'active' ? 'bg-emerald-50 text-emerald-700' : p.status === 'draft' ? 'bg-gray-100 text-gray-600' : 'bg-red-50 text-red-600'
                return `
                  <tr class="hover:bg-slate-50/60">
                    <td class="px-4 py-3">
                      <div class="flex items-center gap-3 min-w-[220px]">
                        ${img}
                        <div class="min-w-0">
                          <a href="/product/${esc(p.slug)}" class="font-medium text-navy-900 hover:text-brand-600 line-clamp-1">${esc(p.title)}</a>
                          <div class="flex items-center gap-2 text-[11px] text-gray-400 mt-0.5">
                            ${p.model_number ? `<span>SKU: ${esc(p.model_number)}</span>` : ''}
                            ${p.dropship_available ? '<span class="text-blue-600">Dropship</span>' : ''}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td class="px-4 py-3 whitespace-nowrap">
                      <div class="font-semibold text-navy-900">$${Number(p.price_min || 0).toFixed(2)}${p.price_max && p.price_max > p.price_min ? ` – $${Number(p.price_max).toFixed(2)}` : ''}</div>
                      <div class="text-[11px] text-gray-400">MOQ ${esc(p.min_order_qty || 1)} ${esc(p.unit || 'piece')}</div>
                    </td>
                    <td class="px-4 py-3 whitespace-nowrap">
                      <span class="text-xs font-semibold px-2 py-0.5 rounded ${qColor}">${q.score}/100</span>
                    </td>
                    <td class="px-4 py-3 whitespace-nowrap">
                      <span class="text-xs font-medium px-2 py-0.5 rounded capitalize ${sColor}">${esc(p.status)}</span>
                    </td>
                    <td class="px-4 py-3 text-right whitespace-nowrap space-x-1">
                      <button type="button" data-push-id="${esc(p.id)}" title="Push to Shopify / eBay / CJ" class="px-2.5 py-1.5 text-xs font-medium rounded-lg bg-brand-50 text-brand-700 hover:bg-brand-100 transition">
                        <i class="fas fa-paper-plane mr-1"></i>Push
                      </button>
                      <button type="button" data-edit-id="${esc(p.id)}" class="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-gray-200 text-navy-700 hover:bg-gray-50 transition">Edit</button>
                      <button type="button" data-del-id="${esc(p.id)}" class="px-2 py-1.5 text-xs rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50 transition"><i class="fas fa-trash"></i></button>
                    </td>
                  </tr>`
              })
              .join('')}
          </tbody>
        </table>
      </div>`

    tableEl.querySelectorAll('[data-push-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const p = productsCache.find((x) => String(x.id) === btn.dataset.pushId)
        if (p) openPushModal(p)
      })
    })
    tableEl.querySelectorAll('[data-edit-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const p = productsCache.find((x) => String(x.id) === btn.dataset.editId)
        if (p) openModal(p)
      })
    })
    tableEl.querySelectorAll('[data-del-id]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (!confirm('Delete this product listing?')) return
        const res = await fetch(`/api/products/${encodeURIComponent(btn.dataset.delId)}`, { method: 'DELETE' })
        if (res.ok) {
          toast('Product deleted.', 'success')
          loadProducts()
        } else {
          toast('Failed to delete product.', 'error')
        }
      })
    })
  }

  async function loadProducts() {
    tableEl.innerHTML = '<div class="p-10 text-center text-gray-400 text-sm"><i class="fas fa-spinner fa-spin mr-2"></i>Loading your products...</div>'
    try {
      const res = await fetch('/api/dashboard/products')
      const data = await res.json()
      if (!res.ok) {
        tableEl.innerHTML = `<div class="p-8 text-center text-red-500 text-sm">${esc(data.error || 'Could not load products.')}</div>`
        return
      }
      productsCache = data.products || []
      renderTable()
    } catch {
      tableEl.innerHTML = '<div class="p-8 text-center text-red-500 text-sm">Failed to load products.</div>'
    }
  }

  async function initMeta() {
    const [catsRes, storesRes] = await Promise.all([
      fetch('/api/categories').then((r) => (r.ok ? r.json() : { categories: [] })).catch(() => ({ categories: [] })),
      fetch('/api/stores').then((r) => (r.ok ? r.json() : { stores: [] })).catch(() => ({ stores: [] })),
    ])
    categoriesCache = catsRes.categories || []
    storesCache = storesRes.stores || []
    catSelect.innerHTML =
      '<option value="">Select category...</option>' +
      categoriesCache.map((c) => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('')
  }

  // Wire events
  document.getElementById('new-product-btn').addEventListener('click', () => openModal(null))
  document.getElementById('close-modal-btn').addEventListener('click', closeModal)
  document.getElementById('cancel-modal-btn').addEventListener('click', closeModal)
  document.getElementById('add-tier-btn').addEventListener('click', () => addTierRow())

  document.getElementById('toggle-calc-btn').addEventListener('click', () => {
    document.getElementById('margin-calc-box').classList.toggle('hidden')
  })
  ;['calc-cost', 'calc-ship', 'calc-type', 'calc-val', 'calc-platform', 'calc-99'].forEach((id) => {
    const el = document.getElementById(id)
    el.addEventListener('input', runMarginCalc)
    el.addEventListener('change', runMarginCalc)
  })
  document.getElementById('apply-calc-btn').addEventListener('click', () => {
    const out = document.getElementById('calc-output')
    if (!out.dataset.price) return toast('Enter a unit cost first.', 'error')
    document.getElementById('pf-price-min').value = out.dataset.price
    if (!document.getElementById('pf-price-max').value) {
      document.getElementById('pf-price-max').value = out.dataset.msrp
    }
    updateQualityMeter()
    toast(`Applied suggested price $${out.dataset.price}`, 'success')
  })

  ;['pf-title', 'pf-description', 'pf-image', 'pf-price-min', 'pf-price-max', 'pf-sku', 'pf-origin', 'pf-tags', 'modal-category-select', 'pf-dropship'].forEach((id) => {
    const el = document.getElementById(id)
    if (el) {
      el.addEventListener('input', updateQualityMeter)
      el.addEventListener('change', updateQualityMeter)
    }
  })

  document.getElementById('optimize-copy-btn').addEventListener('click', async () => {
    const titleVal = document.getElementById('pf-title').value.trim()
    if (!titleVal) return toast('Enter a base product title first.', 'error')
    const btn = document.getElementById('optimize-copy-btn')
    btn.disabled = true
    try {
      const res = await fetch('/api/products/optimize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: titleVal,
          description: document.getElementById('pf-description').value,
          category_id: catSelect.value || undefined,
          origin_country: document.getElementById('pf-origin').value,
          unit: document.getElementById('pf-unit').value,
          min_order_qty: document.getElementById('pf-moq').value,
          model_number: document.getElementById('pf-sku').value,
          supply_ability: document.getElementById('pf-supply').value,
          tags: document.getElementById('pf-tags').value,
          dropship_available: document.getElementById('pf-dropship').checked,
          main_image: document.getElementById('pf-image').value,
          price_min: document.getElementById('pf-price-min').value,
          price_max: document.getElementById('pf-price-max').value,
          price_tiers_count: getTiersFromDom().length,
          platform: 'hub',
        }),
      })
      const data = await res.json()
      if (!res.ok) return toast(data.error || 'Optimization failed', 'error')

      document.getElementById('pf-title').value = data.optimized.title
      document.getElementById('pf-description').value = data.optimized.description
      document.getElementById('pf-tags').value = (data.optimized.tags || []).join(', ')
      const warnBox = document.getElementById('optimize-warnings')
      if (data.optimized.warnings && data.optimized.warnings.length) {
        warnBox.innerHTML = data.optimized.warnings.map((w) => `<div><i class="fas fa-circle-info mr-1"></i>${esc(w)}</div>`).join('')
        warnBox.classList.remove('hidden')
      } else {
        warnBox.classList.add('hidden')
      }
      updateQualityMeter()
      toast(`Listing optimized! Quality score: ${data.quality.score}/100`, 'success')
    } catch {
      toast('Could not optimize listing.', 'error')
    } finally {
      btn.disabled = false
    }
  })

  form.addEventListener('submit', async (e) => {
    e.preventDefault()
    const id = form.elements['id'].value.trim()
    const payload = {
      title: document.getElementById('pf-title').value.trim(),
      category_id: catSelect.value || null,
      model_number: document.getElementById('pf-sku').value.trim(),
      main_image: document.getElementById('pf-image').value.trim(),
      description: document.getElementById('pf-description').value.trim(),
      tags: document.getElementById('pf-tags').value.trim(),
      price_min: parseFloat(document.getElementById('pf-price-min').value),
      price_max: document.getElementById('pf-price-max').value ? parseFloat(document.getElementById('pf-price-max').value) : undefined,
      min_order_qty: parseInt(document.getElementById('pf-moq').value || '1', 10),
      unit: document.getElementById('pf-unit').value.trim() || 'piece',
      origin_country: document.getElementById('pf-origin').value.trim(),
      supply_ability: document.getElementById('pf-supply').value.trim(),
      status: document.getElementById('pf-status').value,
      dropship_available: document.getElementById('pf-dropship').checked,
      price_tiers: getTiersFromDom(),
    }

    const pushStoreIds = Array.from(form.querySelectorAll('input[name="push_store_ids"]:checked')).map((el) => el.value)
    const btn = document.getElementById('save-product-btn')
    const prev = btn.textContent
    btn.disabled = true
    btn.textContent = pushStoreIds.length ? 'Saving & Pushing...' : 'Saving...'

    try {
      const url = id ? `/api/products/${encodeURIComponent(id)}` : '/api/products'
      const method = id ? 'PUT' : 'POST'
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const data = await res.json()
      if (!res.ok) return toast(data.error || 'Could not save product', 'error')

      const savedId = id || data.id
      if (pushStoreIds.length > 0 && savedId) {
        const pushRes = await fetch('/api/listings/push', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            product_id: savedId,
            store_connection_ids: pushStoreIds,
            listed_price: payload.price_min,
            compare_at_price: payload.price_max,
            custom_title: payload.title,
            custom_description: payload.description,
            sku: payload.model_number,
            tags: payload.tags,
            push_now: true,
          }),
        })
        const pushData = await pushRes.json().catch(() => ({}))
        if (pushData.synced > 0) {
          toast(`Saved & pushed to ${pushData.synced} store(s)${pushData.failed ? ` (${pushData.failed} failed)` : ''}!`, pushData.failed ? 'error' : 'success')
        } else {
          toast(`Saved on Hub. External push error: ${pushData.results?.[0]?.message || 'Check Listings tab'}`, 'error')
        }
      } else {
        toast(id ? 'Product updated!' : 'Product published to Axe\'s Era Trade HUB!', 'success')
      }

      closeModal()
      loadProducts()
    } catch {
      toast('Network error saving product.', 'error')
    } finally {
      btn.disabled = false
      btn.textContent = prev
    }
  })

  document.getElementById('close-push-modal-btn').addEventListener('click', () => pushModal.classList.add('hidden'))
  pushForm.addEventListener('submit', (e) => {
    e.preventDefault()
    executeQuickPush(true)
  })
  document.getElementById('push-queue-btn').addEventListener('click', () => executeQuickPush(false))

  initMeta().then(loadProducts)
})()
