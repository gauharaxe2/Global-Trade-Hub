import { Hono } from 'hono'
import { layout } from '../lib/layout'
import { placeholderImg } from './pages-home'
import type { AppBindings, AppVariables } from '../lib/middleware'
import { getSupplierBySlug, listActiveProducts, listSuppliers } from '../lib/firestore-data'

const pages = new Hono<{ Bindings: AppBindings; Variables: AppVariables }>()

pages.get('/suppliers', async (c) => {
  const allSuppliers = await listSuppliers()
  const countries = {
    results: Array.from(new Set(allSuppliers.map((s) => s.country).filter(Boolean)))
      .sort((a, b) => a.localeCompare(b))
      .map((country) => ({ country })),
  }

  const content = `
  <div class="max-w-7xl mx-auto px-4 py-6">
    <nav class="text-xs text-gray-400 mb-4"><a href="/" class="hover:text-brand-500">Home</a> <i class="fas fa-chevron-right mx-1 text-[8px]"></i> <span class="text-navy-700">Suppliers</span></nav>

    <div class="bg-gradient-to-r from-navy-800 to-navy-900 rounded-2xl p-8 mb-6 text-white">
      <h1 class="font-display font-700 text-2xl md:text-3xl mb-2">Verified Global Suppliers</h1>
      <p class="text-navy-200 max-w-xl">Browse thousands of manufacturers and wholesalers, verified for quality and reliability.</p>
    </div>

    <div class="grid lg:grid-cols-[260px_1fr] gap-6">
      <aside class="hidden lg:block">
        <div class="bg-white rounded-xl border border-gray-100 p-5 sticky top-20">
          <h3 class="font-semibold text-navy-900 mb-4">Filters</h3>
          <div class="mb-5">
            <h4 class="text-sm font-medium text-navy-700 mb-2">Search</h4>
            <input id="filter-search" type="text" placeholder="Company name..." class="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm" />
          </div>
          <div class="mb-5">
            <h4 class="text-sm font-medium text-navy-700 mb-2">Business Type</h4>
            <select id="filter-type" class="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm">
              <option value="">All Types</option>
              <option value="manufacturer">Manufacturer</option>
              <option value="wholesaler">Wholesaler</option>
            </select>
          </div>
          <div class="mb-5">
            <h4 class="text-sm font-medium text-navy-700 mb-2">Country</h4>
            <select id="filter-country" class="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm">
              <option value="">All Countries</option>
              ${(countries.results as any[]).map((row) => `<option value="${row.country}">${row.country}</option>`).join('')}
            </select>
          </div>
          <div class="mb-5">
            <label class="flex items-center gap-2 text-sm text-navy-700 cursor-pointer">
              <input type="checkbox" id="filter-verified" class="rounded text-brand-500 focus:ring-brand-400" />
              Verified Only
            </label>
          </div>
          <button id="apply-filters" class="w-full bg-navy-800 hover:bg-navy-900 text-white font-medium py-2.5 rounded-lg text-sm transition">Apply Filters</button>
        </div>
      </aside>

      <div>
        <p class="text-sm text-gray-500 mb-4" id="results-count"></p>
        <div id="suppliers-grid" class="grid md:grid-cols-2 xl:grid-cols-3 gap-5 min-h-[400px]"></div>
        <div id="pagination" class="flex items-center justify-center gap-2 mt-8"></div>
      </div>
    </div>
  </div>`

  return c.html(layout(content, { title: 'Verified Global Suppliers', activeNav: 'suppliers', pageScript: '/static/js/suppliers.js' }))
})

pages.get('/suppliers/:slug', async (c) => {
  const slug = c.req.param('slug')
  const supplier = await getSupplierBySlug(slug)

  if (!supplier) {
    return c.html(
      layout(`<div class="max-w-3xl mx-auto px-4 py-24 text-center">
        <i class="fas fa-store-slash text-5xl text-gray-300 mb-4"></i>
        <h1 class="text-xl font-semibold text-navy-800">Supplier not found</h1>
        <a href="/suppliers" class="text-brand-500 hover:underline mt-3 inline-block">Browse all suppliers</a>
      </div>`, { title: 'Not Found' }),
      404
    )
  }

  const allProducts = await listActiveProducts()
  const products = allProducts
    .filter((p) => String(p.supplier_id) === String(supplier.id))
    .sort((a, b) => b.created_at.localeCompare(a.created_at))

  let certs: string[] = []
  try {
    certs = JSON.parse((supplier.certifications as string) || '[]')
  } catch {}

  const content = `
  <div class="bg-gradient-to-br from-navy-800 to-navy-900 text-white">
    <div class="max-w-7xl mx-auto px-4 py-10">
      <div class="flex flex-col md:flex-row items-start md:items-center gap-6">
        <div class="w-20 h-20 rounded-xl bg-white text-navy-800 flex items-center justify-center font-bold text-3xl shrink-0">${(supplier.company_name as string)[0]}</div>
        <div class="flex-1">
          <div class="flex items-center gap-2 flex-wrap mb-1">
            <h1 class="font-display font-700 text-2xl">${supplier.company_name}</h1>
            ${supplier.verified_badge ? '<span class="text-xs bg-white/15 px-2 py-1 rounded-full"><i class="fas fa-badge-check text-brand-400 mr-1"></i>Verified</span>' : ''}
            ${supplier.gold_supplier ? '<span class="badge-gold text-white text-[10px] font-bold px-2 py-1 rounded"><i class="fas fa-crown mr-1"></i>GOLD SUPPLIER</span>' : ''}
          </div>
          <p class="text-navy-300 capitalize">${supplier.business_type} · ${supplier.country}${supplier.city ? ', ' + supplier.city : ''} · Est. ${supplier.year_established || '—'}</p>
          <div class="flex flex-wrap gap-6 mt-4 text-sm">
            <div><span class="font-semibold text-lg">${Number(supplier.rating).toFixed(1)}</span> <span class="text-navy-300">Rating</span></div>
            <div><span class="font-semibold text-lg">${supplier.response_rate}%</span> <span class="text-navy-300">Response Rate</span></div>
            <div><span class="font-semibold text-lg">${supplier.total_transactions}+</span> <span class="text-navy-300">Transactions</span></div>
            <div><span class="font-semibold text-lg">${products.length}</span> <span class="text-navy-300">Products</span></div>
          </div>
        </div>
        <button id="contact-supplier-page-btn" data-supplier-id="${supplier.id}" data-supplier-name="${(supplier.company_name as string).replace(/"/g, '&quot;')}" class="bg-brand-500 hover:bg-brand-600 text-white font-semibold px-6 py-3 rounded-lg transition shrink-0">
          <i class="fas fa-comment-dots mr-2"></i>Contact Supplier
        </button>
      </div>
    </div>
  </div>

  <div class="max-w-7xl mx-auto px-4 py-8">
    <div class="grid lg:grid-cols-[1fr_320px] gap-8">
      <div>
        <div class="bg-white rounded-xl border border-gray-100 p-6 mb-6">
          <h2 class="font-semibold text-navy-900 mb-3">About ${supplier.company_name}</h2>
          <p class="text-sm text-gray-600 leading-relaxed">${supplier.description || 'No description provided.'}</p>
          ${
            certs.length
              ? `<div class="flex flex-wrap gap-2 mt-4">${certs
                  .map((cert) => `<span class="text-xs bg-navy-50 text-navy-700 px-3 py-1.5 rounded-full"><i class="fas fa-certificate text-brand-500 mr-1"></i>${cert}</span>`)
                  .join('')}</div>`
              : ''
          }
        </div>

        <h2 class="font-display font-700 text-xl text-navy-900 mb-4">Products from this Supplier (${products.length})</h2>
        <div class="grid grid-cols-2 md:grid-cols-3 gap-5">
          ${(products as any[])
            .map(
              (p) => `
            <a href="/products/${p.slug}" class="bg-white rounded-xl border border-gray-100 hover:shadow-cardHover transition overflow-hidden">
              <img src="${p.main_image || placeholderImg(p.title)}" class="w-full h-36 object-cover" onerror="this.src='${placeholderImg(p.title)}'"/>
              <div class="p-3">
                <p class="text-sm font-medium text-navy-800 line-clamp-2 mb-1">${p.title}</p>
                <p class="text-brand-600 font-bold text-sm">$${Number(p.price_min).toFixed(2)}${p.price_max && p.price_max > p.price_min ? ' - $' + Number(p.price_max).toFixed(2) : ''}</p>
                <p class="text-xs text-gray-400 mt-1">MOQ ${p.min_order_qty} ${p.unit}</p>
              </div>
            </a>`
            )
            .join('')}
        </div>
      </div>

      <div>
        <div class="bg-white rounded-xl border border-gray-100 p-5 sticky top-20">
          <h3 class="font-semibold text-navy-900 mb-4">Company Details</h3>
          <dl class="space-y-3 text-sm">
            <div class="flex justify-between"><dt class="text-gray-400">Business Type</dt><dd class="text-navy-700 capitalize font-medium">${supplier.business_type}</dd></div>
            <div class="flex justify-between"><dt class="text-gray-400">Country/Region</dt><dd class="text-navy-700 font-medium">${supplier.country}</dd></div>
            <div class="flex justify-between"><dt class="text-gray-400">Year Established</dt><dd class="text-navy-700 font-medium">${supplier.year_established || '—'}</dd></div>
            <div class="flex justify-between"><dt class="text-gray-400">Employees</dt><dd class="text-navy-700 font-medium">${supplier.employees_range || '—'}</dd></div>
            <div class="flex justify-between"><dt class="text-gray-400">Response Time</dt><dd class="text-navy-700 font-medium">${supplier.response_time}</dd></div>
            <div class="flex justify-between"><dt class="text-gray-400">Min. Order Value</dt><dd class="text-navy-700 font-medium">$${Number(supplier.min_order_value || 0).toFixed(2)}</dd></div>
          </dl>
        </div>
      </div>
    </div>
  </div>`

  return c.html(layout(content, { title: supplier.company_name as string, activeNav: 'suppliers', pageScript: '/static/js/supplier-detail.js' }))
})

export default pages
