import { Hono } from 'hono'
import { layout } from '../lib/layout'
import { placeholderImg } from './pages-home'

type Bindings = { DB: D1Database }
const pages = new Hono<{ Bindings: Bindings }>()

pages.get('/products/:slug', async (c) => {
  const slug = c.req.param('slug')
  const product = await c.env.DB.prepare(
    `SELECT p.*, s.company_name as supplier_name, s.slug as supplier_slug, s.country as supplier_country,
            s.verified_badge, s.gold_supplier, s.response_rate, s.response_time, s.rating as supplier_rating,
            s.total_transactions, s.year_established, s.business_type,
            c.name as category_name, c.slug as category_slug
     FROM products p JOIN suppliers s ON s.id = p.supplier_id LEFT JOIN categories c ON c.id = p.category_id
     WHERE p.slug = ?`
  )
    .bind(slug)
    .first()

  if (!product) {
    return c.html(
      layout(`<div class="max-w-3xl mx-auto px-4 py-24 text-center">
        <i class="fas fa-box-open text-5xl text-gray-300 mb-4"></i>
        <h1 class="text-xl font-semibold text-navy-800">Product not found</h1>
        <a href="/products" class="text-brand-500 hover:underline mt-3 inline-block">Browse all products</a>
      </div>`, { title: 'Not Found' }),
      404
    )
  }

  const tiers = await c.env.DB.prepare(
    `SELECT min_qty, max_qty, price FROM product_price_tiers WHERE product_id = ? ORDER BY min_qty ASC`
  )
    .bind(product.id)
    .all()

  const images: string[] = (() => {
    try {
      const arr = JSON.parse((product.images as string) || '[]')
      return Array.isArray(arr) && arr.length ? arr : [product.main_image as string]
    } catch {
      return [product.main_image as string]
    }
  })().filter(Boolean)

  const mainImg = images[0] || placeholderImg(product.title as string)

  const related = await c.env.DB.prepare(
    `SELECT id, title, slug, main_image, price_min, price_max, currency, rating FROM products
     WHERE category_id = ? AND id != ? AND status='active' LIMIT 6`
  )
    .bind(product.category_id, product.id)
    .all()

  const reviews = await c.env.DB.prepare(
    `SELECT r.rating, r.comment, r.created_at, u.full_name, u.company_name FROM reviews r
     JOIN users u ON u.id = r.user_id WHERE r.product_id = ? ORDER BY r.created_at DESC LIMIT 10`
  )
    .bind(product.id)
    .all()

  const priceStr =
    product.price_max && (product.price_max as number) > (product.price_min as number)
      ? `$${Number(product.price_min).toFixed(2)} - $${Number(product.price_max).toFixed(2)}`
      : `$${Number(product.price_min).toFixed(2)}`

  const content = `
  <div class="max-w-7xl mx-auto px-4 py-6">
    <nav class="text-xs text-gray-400 mb-4 flex items-center flex-wrap gap-1">
      <a href="/" class="hover:text-brand-500">Home</a><i class="fas fa-chevron-right text-[8px]"></i>
      <a href="/products" class="hover:text-brand-500">Products</a>
      ${product.category_name ? `<i class="fas fa-chevron-right text-[8px]"></i><a href="/products?category=${product.category_slug}" class="hover:text-brand-500">${product.category_name}</a>` : ''}
      <i class="fas fa-chevron-right text-[8px]"></i><span class="text-navy-700 truncate max-w-xs">${product.title}</span>
    </nav>

    <div class="grid lg:grid-cols-[minmax(0,1fr)_420px] gap-8">
      <!-- LEFT: Gallery + description -->
      <div>
        <div class="grid md:grid-cols-[100px_1fr] gap-4 mb-8">
          <div class="hidden md:flex md:flex-col gap-2 order-2 md:order-1 max-h-[420px] overflow-y-auto scrollbar-thin">
            ${images
              .map(
                (img, i) => `
              <button data-thumb data-src="${img}" class="thumb-btn border-2 ${i === 0 ? 'border-brand-500' : 'border-gray-100'} rounded-lg overflow-hidden shrink-0">
                <img src="${img}" class="w-20 h-20 object-cover" onerror="this.src='${placeholderImg(product.title as string)}'"/>
              </button>`
              )
              .join('')}
          </div>
          <div class="order-1 md:order-2 bg-white rounded-xl border border-gray-100 overflow-hidden">
            <img id="main-product-image" src="${mainImg}" class="w-full h-[420px] object-cover" onerror="this.src='${placeholderImg(product.title as string)}'"/>
          </div>
        </div>

        <div class="bg-white rounded-xl border border-gray-100 p-6 mb-6">
          <div class="flex border-b border-gray-100 mb-4 gap-6 text-sm font-medium">
            <button class="tab-btn tab-active pb-3" data-tab="description">Description</button>
            <button class="tab-btn pb-3 text-gray-500" data-tab="specs">Specifications</button>
            <button class="tab-btn pb-3 text-gray-500" data-tab="reviews">Reviews (${reviews.results.length})</button>
          </div>
          <div id="tab-description" class="tab-content text-sm text-gray-600 leading-relaxed whitespace-pre-line">
            ${product.description || 'No description provided.'}
          </div>
          <div id="tab-specs" class="tab-content hidden text-sm">
            <table class="w-full text-left">
              <tbody class="divide-y divide-gray-100">
                <tr><td class="py-2 text-gray-400 w-1/3">Model Number</td><td class="py-2 text-navy-700">${product.model_number || '—'}</td></tr>
                <tr><td class="py-2 text-gray-400">Origin</td><td class="py-2 text-navy-700">${product.origin_country || '—'}</td></tr>
                <tr><td class="py-2 text-gray-400">Supply Ability</td><td class="py-2 text-navy-700">${product.supply_ability || '—'}</td></tr>
                <tr><td class="py-2 text-gray-400">Min. Order Quantity</td><td class="py-2 text-navy-700">${product.min_order_qty} ${product.unit}</td></tr>
                <tr><td class="py-2 text-gray-400">Dropship Available</td><td class="py-2 text-navy-700">${product.dropship_available ? 'Yes' : 'No'}</td></tr>
              </tbody>
            </table>
          </div>
          <div id="tab-reviews" class="tab-content hidden text-sm">
            ${
              reviews.results.length
                ? (reviews.results as any[])
                    .map(
                      (r) => `
              <div class="border-b border-gray-50 py-3">
                <div class="flex items-center justify-between mb-1">
                  <span class="font-medium text-navy-800">${r.company_name || r.full_name}</span>
                  <span class="text-amber-400 text-xs">${'★'.repeat(r.rating)}${'☆'.repeat(5 - r.rating)}</span>
                </div>
                <p class="text-gray-500">${r.comment || ''}</p>
              </div>`
                    )
                    .join('')
                : '<p class="text-gray-400">No reviews yet.</p>'
            }
          </div>
        </div>

        <!-- Supplier card (mobile visible too) -->
        <div class="bg-white rounded-xl border border-gray-100 p-6">
          <h3 class="font-semibold text-navy-900 mb-4">Supplier Information</h3>
          <div class="flex items-start gap-4">
            <div class="w-14 h-14 rounded-lg bg-navy-800 text-white flex items-center justify-center font-bold text-xl shrink-0">${(product.supplier_name as string)[0]}</div>
            <div class="flex-1 min-w-0">
              <div class="flex items-center gap-2 flex-wrap">
                <a href="/suppliers/${product.supplier_slug}" class="font-semibold text-navy-900 hover:text-brand-500">${product.supplier_name}</a>
                ${product.verified_badge ? '<span class="text-xs bg-brand-50 text-brand-600 px-2 py-0.5 rounded-full"><i class="fas fa-badge-check mr-1"></i>Verified</span>' : ''}
                ${product.gold_supplier ? '<span class="badge-gold text-white text-[10px] font-bold px-2 py-0.5 rounded"><i class="fas fa-crown mr-1"></i>GOLD</span>' : ''}
              </div>
              <p class="text-xs text-gray-400 capitalize mt-1">${product.business_type} · ${product.supplier_country} · Est. ${product.year_established || '—'}</p>
              <div class="grid grid-cols-3 gap-4 mt-4 text-center">
                <div><p class="font-semibold text-navy-800">${Number(product.supplier_rating).toFixed(1)}</p><p class="text-[11px] text-gray-400">Rating</p></div>
                <div><p class="font-semibold text-navy-800">${product.response_rate}%</p><p class="text-[11px] text-gray-400">Response Rate</p></div>
                <div><p class="font-semibold text-navy-800">${product.total_transactions}+</p><p class="text-[11px] text-gray-400">Transactions</p></div>
              </div>
              <a href="/suppliers/${product.supplier_slug}" class="inline-block mt-4 text-sm text-brand-500 hover:underline">View Supplier Storefront <i class="fas fa-arrow-right ml-1"></i></a>
            </div>
          </div>
        </div>
      </div>

      <!-- RIGHT: Buy box -->
      <div>
        <div class="bg-white rounded-xl border border-gray-100 p-6 sticky top-20">
          <h1 class="text-xl font-semibold text-navy-900 mb-2 leading-snug">${product.title}</h1>
          <div class="flex items-center gap-3 mb-4 text-sm">
            <span class="flex items-center gap-1 text-amber-400"><i class="fas fa-star"></i><span class="text-navy-700 font-medium">${Number(product.rating).toFixed(1)}</span></span>
            <span class="text-gray-300">|</span>
            <span class="text-gray-500">${product.total_reviews} reviews</span>
            <span class="text-gray-300">|</span>
            <span class="text-gray-500">${product.total_orders} orders</span>
          </div>

          <div class="bg-brand-50 rounded-lg p-4 mb-4">
            <p class="text-2xl font-bold text-brand-600" id="display-price">${priceStr}</p>
            <p class="text-xs text-gray-500 mt-1">Price per ${product.unit} · MOQ ${product.min_order_qty} ${product.unit}</p>
          </div>

          ${
            tiers.results.length
              ? `
          <div class="mb-4">
            <h4 class="text-sm font-medium text-navy-700 mb-2">Bulk Pricing Tiers</h4>
            <table class="w-full text-sm border border-gray-100 rounded-lg overflow-hidden">
              <thead class="bg-gray-50 text-gray-500 text-xs">
                <tr><th class="text-left py-2 px-3 font-medium">Quantity</th><th class="text-right py-2 px-3 font-medium">Price / ${product.unit}</th></tr>
              </thead>
              <tbody class="divide-y divide-gray-50">
                ${(tiers.results as any[])
                  .map(
                    (t) => `
                  <tr><td class="py-2 px-3 text-navy-700">${t.min_qty}${t.max_qty ? ' - ' + t.max_qty : '+'}</td><td class="py-2 px-3 text-right font-medium text-navy-800">$${Number(t.price).toFixed(2)}</td></tr>`
                  )
                  .join('')}
              </tbody>
            </table>
          </div>`
              : ''
          }

          <div class="mb-5">
            <label class="text-sm font-medium text-navy-700 mb-2 block">Quantity (${product.unit})</label>
            <div class="flex items-center border border-gray-200 rounded-lg w-fit">
              <button id="qty-minus" class="w-10 h-10 flex items-center justify-center text-gray-500 hover:bg-gray-50">−</button>
              <input id="qty-input" type="number" value="${product.min_order_qty}" min="${product.min_order_qty}" class="w-20 h-10 text-center border-x border-gray-200 outline-none" />
              <button id="qty-plus" class="w-10 h-10 flex items-center justify-center text-gray-500 hover:bg-gray-50">+</button>
            </div>
          </div>

          <div class="space-y-2 mb-4">
            <button id="add-to-cart-btn" data-product-id="${product.id}" class="w-full bg-brand-500 hover:bg-brand-600 text-white font-semibold py-3 rounded-lg transition flex items-center justify-center gap-2">
              <i class="fas fa-cart-plus"></i> Add to Cart
            </button>
            <button id="contact-supplier-btn" data-supplier-id="${product.supplier_id}" data-supplier-name="${(product.supplier_name as string).replace(/"/g, '&quot;')}" data-product-id2="${product.id}" data-product-title="${(product.title as string).replace(/"/g, '&quot;')}" class="w-full border border-navy-800 text-navy-800 hover:bg-navy-50 font-semibold py-3 rounded-lg transition flex items-center justify-center gap-2">
              <i class="fas fa-comment-dots"></i> Contact Supplier
            </button>
            <button id="wishlist-toggle-btn" data-product-id="${product.id}" class="w-full border border-gray-200 text-gray-600 hover:bg-gray-50 font-medium py-2.5 rounded-lg transition flex items-center justify-center gap-2 text-sm">
              <i class="far fa-heart"></i> Save to Wishlist
            </button>
            <button id="add-to-sourcing-btn" data-product-id="${product.id}" class="hidden w-full border border-gray-200 text-gray-600 hover:bg-gray-50 font-medium py-2.5 rounded-lg transition flex items-center justify-center gap-2 text-sm">
              <i class="fas fa-magnifying-glass-dollar"></i> Add to Sourcing List
            </button>
          </div>

          ${product.dropship_available ? `
          <div class="flex items-center gap-2 text-xs text-emerald-600 bg-emerald-50 rounded-lg px-3 py-2 mb-2">
            <i class="fas fa-truck-fast"></i> Dropshipping supported for this product
          </div>` : ''}
          <div class="flex items-center gap-2 text-xs text-navy-500 bg-navy-50 rounded-lg px-3 py-2">
            <i class="fas fa-shield-halved"></i> Protected by Trade Assurance
          </div>
        </div>
      </div>
    </div>

    ${
      related.results.length
        ? `
    <div class="mt-12">
      <h2 class="font-display font-700 text-xl text-navy-900 mb-5">Related Products</h2>
      <div class="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        ${(related.results as any[])
          .map(
            (r) => `
          <a href="/products/${r.slug}" class="bg-white rounded-xl border border-gray-100 hover:shadow-cardHover transition overflow-hidden">
            <img src="${r.main_image || placeholderImg(r.title)}" class="w-full h-32 object-cover" onerror="this.src='${placeholderImg(r.title)}'"/>
            <div class="p-2.5">
              <p class="text-xs font-medium text-navy-800 line-clamp-2 mb-1">${r.title}</p>
              <p class="text-brand-600 font-bold text-xs">$${Number(r.price_min).toFixed(2)}</p>
            </div>
          </a>`
          )
          .join('')}
      </div>
    </div>`
        : ''
    }
  </div>`

  return c.html(
    layout(content, {
      title: product.title as string,
      description: (product.description as string)?.substring(0, 160),
      activeNav: 'products',
      pageScript: '/static/js/product-detail.js'
    })
  )
})

export default pages
