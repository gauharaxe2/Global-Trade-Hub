import { Hono } from 'hono'
import { layout } from '../lib/layout'
import type { AppBindings, AppVariables } from '../lib/middleware'
import { listActiveProducts, listCategories, listSuppliers } from '../lib/firestore-data'

const pages = new Hono<{ Bindings: AppBindings; Variables: AppVariables }>()

pages.get('/', async (c) => {
  const [allCategories, allProducts, allSuppliers] = await Promise.all([
    listCategories(),
    listActiveProducts(),
    listSuppliers(),
  ])

  const supMap = new Map(allSuppliers.map((s) => [String(s.id), s]))
  const prodCountBySup = new Map<string, number>()
  for (const p of allProducts) {
    const k = String(p.supplier_id)
    prodCountBySup.set(k, (prodCountBySup.get(k) || 0) + 1)
  }

  const categories = {
    results: allCategories.filter((cat) => cat.parent_id === null).slice(0, 12),
  }

  const enrichProduct = (p: (typeof allProducts)[number]) => {
    const s = supMap.get(String(p.supplier_id))
    return {
      ...p,
      supplier_name: s?.company_name || 'Global Supplier',
      supplier_country: s?.country || p.origin_country || 'Global',
      verified_badge: s?.verified_badge ?? 0,
    }
  }

  const sortedByNewest = [...allProducts].sort(
    (a, b) => b.created_at.localeCompare(a.created_at) || Number(b.id) - Number(a.id)
  )

  const featured = {
    results: sortedByNewest.filter((p) => p.featured).slice(0, 8).map(enrichProduct),
  }

  const newArrivals = {
    results: sortedByNewest.slice(0, 10).map(enrichProduct),
  }

  const topSuppliers = {
    results: [...allSuppliers]
      .sort((a, b) => b.gold_supplier - a.gold_supplier || b.rating - a.rating)
      .slice(0, 6)
      .map((s) => ({
        ...s,
        product_count: prodCountBySup.get(String(s.id)) || 0,
      })),
  }

  const distinctCountries = new Set(allSuppliers.map((s) => s.country).filter(Boolean))
  const stats = {
    supplier_count: allSuppliers.length,
    product_count: allProducts.length,
    country_count: distinctCountries.size,
  }

  const content = `
  <!-- HERO -->
  <section class="relative bg-gradient-to-br from-navy-900 via-navy-800 to-navy-900 hero-pattern overflow-hidden">
    <div class="max-w-7xl mx-auto px-4 py-16 md:py-24 relative z-10">
      <div class="grid md:grid-cols-2 gap-10 items-center">
        <div>
          <span class="inline-flex items-center gap-2 bg-brand-500/15 text-brand-300 text-xs font-semibold px-3 py-1.5 rounded-full mb-5 border border-brand-500/30">
            <i class="fas fa-bolt"></i> Global B2B Sourcing Platform
          </span>
          <h1 class="font-display font-800 text-4xl md:text-5xl lg:text-6xl text-white leading-tight mb-6">
            Source Smarter.<br/><span class="text-brand-400">Sell Globally.</span>
          </h1>
          <p class="text-navy-200 text-lg mb-8 max-w-xl">
            Connect directly with verified manufacturers, wholesalers, and dropship suppliers across 190+ countries. Bulk pricing, trade assurance, zero middlemen.
          </p>
          <form id="hero-search-form" class="flex flex-col sm:flex-row gap-3 max-w-xl mb-8">
            <div class="relative flex-1">
              <i class="fas fa-search absolute left-4 top-1/2 -translate-y-1/2 text-gray-400"></i>
              <input id="hero-search-input" type="text" placeholder="Try 'bluetooth speakers' or 'organic cotton'"
                class="w-full h-13 pl-11 pr-4 py-3.5 rounded-xl border-0 focus:ring-2 focus:ring-brand-400 outline-none text-navy-900 text-sm" />
            </div>
            <button class="h-13 px-6 py-3.5 bg-brand-500 hover:bg-brand-600 text-white font-semibold rounded-xl transition shadow-lg shadow-brand-500/30 whitespace-nowrap">
              Search Products
            </button>
          </form>
          <div class="flex flex-wrap items-center gap-x-8 gap-y-3 text-sm">
            <div class="flex items-center gap-2 text-navy-200"><i class="fas fa-shield-check text-brand-400"></i> Trade Assurance</div>
            <div class="flex items-center gap-2 text-navy-200"><i class="fas fa-truck-fast text-brand-400"></i> Global Logistics</div>
            <div class="flex items-center gap-2 text-navy-200"><i class="fas fa-certificate text-brand-400"></i> Verified Suppliers</div>
          </div>
        </div>
        <div class="hidden md:grid grid-cols-2 gap-4">
          <div class="bg-white/10 backdrop-blur border border-white/10 rounded-2xl p-6 text-center">
            <div class="text-3xl font-800 text-white font-display">${(stats?.supplier_count as number) || 0}+</div>
            <div class="text-navy-300 text-sm mt-1">Verified Suppliers</div>
          </div>
          <div class="bg-white/10 backdrop-blur border border-white/10 rounded-2xl p-6 text-center">
            <div class="text-3xl font-800 text-white font-display">${(stats?.product_count as number) || 0}+</div>
            <div class="text-navy-300 text-sm mt-1">Active Products</div>
          </div>
          <div class="bg-white/10 backdrop-blur border border-white/10 rounded-2xl p-6 text-center">
            <div class="text-3xl font-800 text-white font-display">${(stats?.country_count as number) || 0}+</div>
            <div class="text-navy-300 text-sm mt-1">Countries Served</div>
          </div>
          <div class="bg-white/10 backdrop-blur border border-white/10 rounded-2xl p-6 text-center">
            <div class="text-3xl font-800 text-white font-display">24/7</div>
            <div class="text-navy-300 text-sm mt-1">Trade Support</div>
          </div>
        </div>
      </div>
    </div>
  </section>

  <!-- CATEGORIES -->
  <section class="max-w-7xl mx-auto px-4 py-12">
    <div class="flex items-center justify-between mb-6">
      <h2 class="font-display font-700 text-2xl text-navy-900">Shop by Category</h2>
      <a href="/products" class="text-brand-500 hover:text-brand-600 text-sm font-medium">View all <i class="fas fa-arrow-right ml-1"></i></a>
    </div>
    <div class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
      ${(categories.results as any[])
        .map(
          (cat) => `
        <a href="/products?category=${cat.slug}" class="group bg-white border border-gray-100 rounded-xl p-5 flex flex-col items-center gap-3 hover:shadow-card hover:border-brand-200 transition text-center">
          <div class="w-14 h-14 rounded-full bg-brand-50 group-hover:bg-brand-100 flex items-center justify-center transition">
            <i class="${cat.icon || 'fas fa-box'} text-2xl text-brand-500"></i>
          </div>
          <span class="text-sm font-medium text-navy-700 group-hover:text-brand-600">${cat.name}</span>
        </a>`
        )
        .join('')}
    </div>
  </section>

  <!-- VALUE PROPS -->
  <section class="bg-white border-y border-gray-100">
    <div class="max-w-7xl mx-auto px-4 py-12 grid md:grid-cols-4 gap-8">
      <div class="flex items-start gap-4">
        <div class="w-12 h-12 rounded-xl bg-navy-50 flex items-center justify-center shrink-0"><i class="fas fa-industry text-navy-700 text-xl"></i></div>
        <div><h3 class="font-semibold text-navy-900 mb-1">Direct from Manufacturers</h3><p class="text-sm text-gray-500">Cut out middlemen and buy at factory prices with full transparency.</p></div>
      </div>
      <div class="flex items-start gap-4">
        <div class="w-12 h-12 rounded-xl bg-navy-50 flex items-center justify-center shrink-0"><i class="fas fa-boxes-packing text-navy-700 text-xl"></i></div>
        <div><h3 class="font-semibold text-navy-900 mb-1">Bulk & Tiered Pricing</h3><p class="text-sm text-gray-500">Volume discounts automatically applied as your order quantity grows.</p></div>
      </div>
      <div class="flex items-start gap-4">
        <div class="w-12 h-12 rounded-xl bg-navy-50 flex items-center justify-center shrink-0"><i class="fas fa-truck-ramp-box text-navy-700 text-xl"></i></div>
        <div><h3 class="font-semibold text-navy-900 mb-1">Dropshipping Ready</h3><p class="text-sm text-gray-500">Thousands of products support direct dropship fulfillment worldwide.</p></div>
      </div>
      <div class="flex items-start gap-4">
        <div class="w-12 h-12 rounded-xl bg-navy-50 flex items-center justify-center shrink-0"><i class="fas fa-file-shield text-navy-700 text-xl"></i></div>
        <div><h3 class="font-semibold text-navy-900 mb-1">Trade Assurance</h3><p class="text-sm text-gray-500">Secure payments and order protection on every eligible transaction.</p></div>
      </div>
    </div>
  </section>

  <!-- FEATURED PRODUCTS -->
  <section class="max-w-7xl mx-auto px-4 py-12">
    <div class="flex items-center justify-between mb-6">
      <div>
        <h2 class="font-display font-700 text-2xl text-navy-900">Featured Products</h2>
        <p class="text-sm text-gray-500 mt-1">Hand-picked deals from top-rated global suppliers</p>
      </div>
      <a href="/products?featured=1" class="text-brand-500 hover:text-brand-600 text-sm font-medium">View all <i class="fas fa-arrow-right ml-1"></i></a>
    </div>
    <div class="grid grid-cols-2 md:grid-cols-4 gap-5">
      ${(featured.results as any[]).map((p) => productCard(p)).join('')}
    </div>
  </section>

  <!-- NEW ARRIVALS STRIP -->
  <section class="bg-navy-50/50 border-y border-gray-100">
    <div class="max-w-7xl mx-auto px-4 py-12">
      <div class="flex items-center justify-between mb-6">
        <h2 class="font-display font-700 text-2xl text-navy-900">New Arrivals</h2>
        <a href="/products?sort=newest" class="text-brand-500 hover:text-brand-600 text-sm font-medium">View all <i class="fas fa-arrow-right ml-1"></i></a>
      </div>
      <div class="flex gap-5 overflow-x-auto pb-4 scrollbar-thin">
        ${(newArrivals.results as any[])
          .map(
            (p) => `
          <a href="/products/${p.slug}" class="shrink-0 w-56 bg-white rounded-xl border border-gray-100 hover:shadow-cardHover transition overflow-hidden">
            <img src="${p.main_image || placeholderImg(p.title)}" class="w-full h-40 object-cover" loading="lazy" onerror="this.src='${placeholderImg(p.title)}'"/>
            <div class="p-3">
              <p class="text-sm font-medium text-navy-800 line-clamp-2 mb-1">${p.title}</p>
              <p class="text-brand-600 font-bold text-sm">${'$' + Number(p.price_min).toFixed(2)}${p.price_max && p.price_max > p.price_min ? ' - $' + Number(p.price_max).toFixed(2) : ''}</p>
              <p class="text-xs text-gray-400 mt-1">MOQ ${p.min_order_qty} ${p.unit}</p>
            </div>
          </a>`
          )
          .join('')}
      </div>
    </div>
  </section>

  <!-- TOP SUPPLIERS -->
  <section class="max-w-7xl mx-auto px-4 py-12">
    <div class="flex items-center justify-between mb-6">
      <div>
        <h2 class="font-display font-700 text-2xl text-navy-900">Top Verified Suppliers</h2>
        <p class="text-sm text-gray-500 mt-1">Manufacturers and wholesalers with proven track records</p>
      </div>
      <a href="/suppliers" class="text-brand-500 hover:text-brand-600 text-sm font-medium">View all <i class="fas fa-arrow-right ml-1"></i></a>
    </div>
    <div class="grid md:grid-cols-3 gap-5">
      ${(topSuppliers.results as any[])
        .map(
          (s) => `
        <a href="/suppliers/${s.slug}" class="bg-white border border-gray-100 rounded-xl p-5 hover:shadow-cardHover transition">
          <div class="flex items-center gap-3 mb-3">
            <div class="w-12 h-12 rounded-lg bg-navy-800 text-white flex items-center justify-center font-bold text-lg shrink-0">${(s.company_name || 'S')[0]}</div>
            <div class="min-w-0">
              <div class="flex items-center gap-1.5">
                <p class="font-semibold text-navy-900 truncate">${s.company_name}</p>
                ${s.verified_badge ? '<i class="fas fa-badge-check text-brand-500 text-sm" title="Verified"></i>' : ''}
              </div>
              <p class="text-xs text-gray-400 capitalize">${s.business_type} · ${s.country}</p>
            </div>
          </div>
          <div class="flex items-center justify-between text-sm">
            <div class="flex items-center gap-1 text-amber-400 text-xs">
              <i class="fas fa-star"></i><span class="text-navy-700 font-medium">${Number(s.rating).toFixed(1)}</span>
            </div>
            <span class="text-gray-400 text-xs">${s.product_count} products</span>
          </div>
          ${s.gold_supplier ? '<span class="badge-gold inline-block mt-3 text-white text-[10px] font-bold px-2 py-1 rounded"><i class="fas fa-crown mr-1"></i>GOLD SUPPLIER</span>' : ''}
        </a>`
        )
        .join('')}
    </div>
  </section>

  <!-- CTA BANNER -->
  <section class="max-w-7xl mx-auto px-4 pb-16">
    <div class="grid md:grid-cols-2 gap-5">
      <div class="bg-gradient-to-br from-brand-500 to-brand-700 rounded-2xl p-8 text-white relative overflow-hidden">
        <i class="fas fa-industry absolute -right-4 -bottom-4 text-8xl text-white/10"></i>
        <h3 class="font-display font-700 text-2xl mb-2">Are You a Manufacturer?</h3>
        <p class="text-brand-100 mb-5 max-w-sm">Reach thousands of global buyers, wholesalers, and dropshippers. List your products for free.</p>
        <a href="/register?role=manufacturer" class="inline-block bg-white text-brand-600 font-semibold px-5 py-2.5 rounded-lg hover:bg-brand-50 transition">Start Selling <i class="fas fa-arrow-right ml-1"></i></a>
      </div>
      <div class="bg-gradient-to-br from-navy-800 to-navy-900 rounded-2xl p-8 text-white relative overflow-hidden">
        <i class="fas fa-truck-fast absolute -right-4 -bottom-4 text-8xl text-white/10"></i>
        <h3 class="font-display font-700 text-2xl mb-2">Launch a Dropshipping Business</h3>
        <p class="text-navy-200 mb-5 max-w-sm">No inventory needed. Source and ship directly from verified global suppliers.</p>
        <a href="/register?role=dropshipper" class="inline-block bg-brand-500 text-white font-semibold px-5 py-2.5 rounded-lg hover:bg-brand-600 transition">Get Started <i class="fas fa-arrow-right ml-1"></i></a>
      </div>
    </div>
  </section>
  `

  return c.html(
    layout(content, {
      title: 'Global B2B Marketplace for Manufacturers, Wholesalers & Dropshippers',
      activeNav: 'home',
      pageScript: '/static/js/home.js'
    })
  )
})

export function productCard(p: any): string {
  const priceStr =
    p.price_max && p.price_max > p.price_min
      ? `$${Number(p.price_min).toFixed(2)} - $${Number(p.price_max).toFixed(2)}`
      : `$${Number(p.price_min).toFixed(2)}`
  return `
  <a href="/products/${p.slug}" class="product-card group bg-white rounded-xl border border-gray-100 hover:shadow-cardHover transition overflow-hidden relative">
    <div class="relative overflow-hidden">
      <img src="${p.main_image || placeholderImg(p.title)}" class="w-full h-44 object-cover group-hover:scale-105 transition duration-300" loading="lazy" onerror="this.src='${placeholderImg(p.title)}'"/>
      ${p.verified_badge ? '<span class="absolute top-2 left-2 bg-navy-900/80 text-white text-[10px] font-semibold px-2 py-1 rounded"><i class="fas fa-badge-check text-brand-400 mr-1"></i>Verified</span>' : ''}
      <button data-wishlist-btn data-product-id="${p.id}" class="product-card-actions opacity-0 md:opacity-0 absolute top-2 right-2 w-8 h-8 rounded-full bg-white/90 hover:bg-white flex items-center justify-center shadow transition">
        <i class="far fa-heart text-navy-700 text-sm"></i>
      </button>
    </div>
    <div class="p-3.5">
      <p class="text-sm font-medium text-navy-800 line-clamp-2 mb-1.5 min-h-[2.5rem]">${p.title}</p>
      <p class="text-brand-600 font-bold text-base">${priceStr}</p>
      <p class="text-xs text-gray-400 mt-0.5">MOQ ${p.min_order_qty || 1} ${p.unit || 'piece'}</p>
      <div class="flex items-center justify-between mt-2 pt-2 border-t border-gray-50">
        <span class="text-xs text-gray-400 truncate max-w-[65%]"><i class="fas fa-shop mr-1"></i>${p.supplier_name || ''}</span>
        <span class="flex items-center gap-1 text-xs text-amber-400"><i class="fas fa-star"></i><span class="text-gray-500">${Number(p.rating || 4.5).toFixed(1)}</span></span>
      </div>
    </div>
  </a>`
}

export function placeholderImg(title: string): string {
  const encoded = encodeURIComponent((title || 'Product').substring(0, 20))
  return `https://placehold.co/400x400/eef2f9/2f5faa?text=${encoded}`
}

export default pages
