import { Hono } from 'hono'
import { layout } from '../lib/layout'
import type { AppBindings, AppVariables } from '../lib/middleware'

const pages = new Hono<{ Bindings: AppBindings; Variables: AppVariables }>()

function dashShell(user: any, activeKey: string, inner: string): string {
  const isSeller = ['manufacturer', 'wholesaler'].includes(user.role)
  const sellerLinks = `
    <a href="/dashboard" class="dash-link ${activeKey === 'overview' ? 'dash-active' : ''}"><i class="fas fa-gauge w-5"></i>Overview</a>
    <a href="/dashboard/products" class="dash-link ${activeKey === 'products' ? 'dash-active' : ''}"><i class="fas fa-boxes-stacked w-5"></i>My Products</a>
    <a href="/dashboard/orders" class="dash-link ${activeKey === 'orders' ? 'dash-active' : ''}"><i class="fas fa-box w-5"></i>Orders</a>
    <a href="/dashboard/rfqs" class="dash-link ${activeKey === 'rfqs' ? 'dash-active' : ''}"><i class="fas fa-file-invoice w-5"></i>RFQ Requests</a>
    <a href="/messages" class="dash-link"><i class="fas fa-comments w-5"></i>Messages</a>
    <a href="/dashboard/stores" class="dash-link ${activeKey === 'stores' ? 'dash-active' : ''}"><i class="fas fa-plug w-5"></i>Connected Stores</a>
    <a href="/dashboard/listings" class="dash-link ${activeKey === 'listings' ? 'dash-active' : ''}"><i class="fas fa-tags w-5"></i>Listings</a>
    <a href="/dashboard/profile" class="dash-link ${activeKey === 'profile' ? 'dash-active' : ''}"><i class="fas fa-building w-5"></i>Company Profile</a>
  `
  const buyerLinks = `
    <a href="/dashboard" class="dash-link ${activeKey === 'overview' ? 'dash-active' : ''}"><i class="fas fa-gauge w-5"></i>Overview</a>
    <a href="/orders" class="dash-link"><i class="fas fa-box w-5"></i>My Orders</a>
    <a href="/rfq/my" class="dash-link"><i class="fas fa-file-invoice w-5"></i>My RFQs</a>
    <a href="/messages" class="dash-link"><i class="fas fa-comments w-5"></i>Messages</a>
    <a href="/wishlist" class="dash-link"><i class="fas fa-heart w-5"></i>Wishlist</a>
    <a href="/sourcing" class="dash-link ${activeKey === 'sourcing' ? 'dash-active' : ''}"><i class="fas fa-magnifying-glass-dollar w-5"></i>Product Sourcing</a>
    <a href="/dashboard/stores" class="dash-link ${activeKey === 'stores' ? 'dash-active' : ''}"><i class="fas fa-plug w-5"></i>Connected Stores</a>
    <a href="/dashboard/listings" class="dash-link ${activeKey === 'listings' ? 'dash-active' : ''}"><i class="fas fa-tags w-5"></i>Listings</a>
  `
  return `
  <div class="max-w-7xl mx-auto px-4 py-6">
    <div class="grid lg:grid-cols-[240px_1fr] gap-6">
      <aside class="hidden lg:block">
        <div class="bg-white rounded-xl border border-gray-100 p-4 sticky top-20">
          <div class="flex items-center gap-3 px-2 py-3 mb-2 border-b border-gray-50">
            <div class="w-10 h-10 rounded-full bg-navy-700 text-white flex items-center justify-center font-bold">${user.full_name[0]}</div>
            <div class="min-w-0">
              <p class="text-sm font-semibold text-navy-800 truncate">${user.full_name}</p>
              <p class="text-xs text-gray-400 capitalize">${user.role}</p>
            </div>
          </div>
          <nav class="flex flex-col gap-1 mt-2">
            ${isSeller ? sellerLinks : buyerLinks}
          </nav>
        </div>
      </aside>
      <div>${inner}</div>
    </div>
  </div>
  <style>
    .dash-link { display:flex; align-items:center; gap:0.6rem; padding:0.6rem 0.75rem; border-radius:0.5rem; font-size:0.875rem; color:#334155; transition:.15s; }
    .dash-link:hover { background:#fff4ed; color:#ea4a05; }
    .dash-active { background:#fff4ed; color:#ea4a05; font-weight:600; }
  </style>`
}

pages.get('/dashboard', async (c) => {
  const user = c.get('user')
  if (!user) return c.redirect('/login?redirect=/dashboard')

  const isSeller = ['manufacturer', 'wholesaler'].includes(user.role)
  const inner = `
    <div id="dashboard-overview" data-is-seller="${isSeller ? '1' : '0'}" class="min-h-[400px]"></div>`

  return c.html(
    layout(dashShell(user, 'overview', inner), {
      title: 'Dashboard',
      pageScript: '/static/js/dashboard-overview.js'
    })
  )
})

pages.get('/dashboard/products', async (c) => {
  const user = c.get('user')
  if (!user || !['manufacturer', 'wholesaler'].includes(user.role)) return c.redirect('/login?redirect=/dashboard/products')

  const inner = `
    <div class="flex items-center justify-between mb-5">
      <h1 class="font-display font-700 text-xl text-navy-900">My Products</h1>
      <button id="new-product-btn" class="bg-brand-500 hover:bg-brand-600 text-white font-medium px-4 py-2.5 rounded-lg text-sm transition">
        <i class="fas fa-plus mr-1.5"></i>Add Product
      </button>
    </div>
    <div id="products-table" class="bg-white rounded-xl border border-gray-100 overflow-hidden min-h-[300px]"></div>

    <!-- Product Modal -->
    <div id="product-modal" class="hidden fixed inset-0 bg-black/40 z-[90] flex items-center justify-center p-4">
      <div class="bg-white rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
        <div class="flex items-center justify-between px-6 py-4 border-b border-gray-100 sticky top-0 bg-white z-10">
          <h3 id="modal-title" class="font-semibold text-navy-900">Add New Product</h3>
          <button id="close-modal-btn" class="text-gray-400 hover:text-gray-600"><i class="fas fa-times text-lg"></i></button>
        </div>
        <form id="product-form" class="p-6 space-y-4">
          <input type="hidden" name="id" />
          <div>
            <label class="text-sm font-medium text-navy-700 block mb-1.5">Product Title *</label>
            <input name="title" required type="text" class="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm" />
          </div>
          <div>
            <label class="text-sm font-medium text-navy-700 block mb-1.5">Category</label>
            <select name="category_id" id="modal-category-select" class="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm"></select>
          </div>
          <div>
            <label class="text-sm font-medium text-navy-700 block mb-1.5">Main Image URL</label>
            <input name="main_image" type="text" placeholder="https://..." class="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm" />
          </div>
          <div>
            <label class="text-sm font-medium text-navy-700 block mb-1.5">Description</label>
            <textarea name="description" rows="3" class="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm"></textarea>
          </div>
          <div class="grid grid-cols-3 gap-3">
            <div>
              <label class="text-sm font-medium text-navy-700 block mb-1.5">Price Min ($) *</label>
              <input name="price_min" required type="number" step="0.01" class="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm" />
            </div>
            <div>
              <label class="text-sm font-medium text-navy-700 block mb-1.5">Price Max ($)</label>
              <input name="price_max" type="number" step="0.01" class="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm" />
            </div>
            <div>
              <label class="text-sm font-medium text-navy-700 block mb-1.5">Unit</label>
              <input name="unit" type="text" value="piece" class="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm" />
            </div>
          </div>
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="text-sm font-medium text-navy-700 block mb-1.5">Min Order Quantity</label>
              <input name="min_order_qty" type="number" value="1" class="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm" />
            </div>
            <div>
              <label class="text-sm font-medium text-navy-700 block mb-1.5">Origin Country</label>
              <input name="origin_country" type="text" class="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm" />
            </div>
          </div>
          <div>
            <label class="text-sm font-medium text-navy-700 block mb-1.5">Supply Ability</label>
            <input name="supply_ability" type="text" placeholder="e.g. 50,000 pieces/month" class="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm" />
          </div>
          <label class="flex items-center gap-2 text-sm text-navy-700 cursor-pointer">
            <input type="checkbox" name="dropship_available" class="rounded text-brand-500" checked/>
            Support Dropshipping
          </label>
          <div class="flex gap-3 pt-2">
            <button type="submit" class="flex-1 bg-brand-500 hover:bg-brand-600 text-white font-semibold py-2.5 rounded-lg transition">Save Product</button>
            <button type="button" id="cancel-modal-btn" class="px-5 py-2.5 border border-gray-200 rounded-lg text-navy-700 hover:bg-gray-50">Cancel</button>
          </div>
        </form>
      </div>
    </div>`

  return c.html(
    layout(dashShell(user, 'products', inner), {
      title: 'My Products',
      pageScript: '/static/js/dashboard-products.js'
    })
  )
})

pages.get('/dashboard/orders', async (c) => {
  const user = c.get('user')
  if (!user || !['manufacturer', 'wholesaler'].includes(user.role)) return c.redirect('/login?redirect=/dashboard/orders')

  const inner = `
    <h1 class="font-display font-700 text-xl text-navy-900 mb-5">Orders Received</h1>
    <div id="seller-orders-table" class="bg-white rounded-xl border border-gray-100 overflow-hidden min-h-[300px]"></div>`

  return c.html(
    layout(dashShell(user, 'orders', inner), { title: 'Orders', pageScript: '/static/js/dashboard-orders.js' })
  )
})

pages.get('/dashboard/rfqs', async (c) => {
  const user = c.get('user')
  if (!user || !['manufacturer', 'wholesaler'].includes(user.role)) return c.redirect('/login?redirect=/dashboard/rfqs')

  const inner = `
    <h1 class="font-display font-700 text-xl text-navy-900 mb-5">Buyer Sourcing Requests</h1>
    <p class="text-sm text-gray-500 mb-5">Browse open RFQs from buyers and submit competitive quotes to win new business.</p>
    <div id="seller-rfq-list" class="space-y-4 min-h-[300px]"></div>`

  return c.html(
    layout(dashShell(user, 'rfqs', inner), { title: 'RFQ Requests', pageScript: '/static/js/dashboard-rfqs.js' })
  )
})

pages.get('/dashboard/stores', async (c) => {
  const user = c.get('user')
  if (!user) return c.redirect('/login?redirect=/dashboard/stores')

  const inner = `
    <div class="flex items-center justify-between mb-5">
      <div>
        <h1 class="font-display font-700 text-xl text-navy-900">Connected Stores</h1>
        <p class="text-sm text-gray-500 mt-1">Connect your e-commerce platforms to sync and sell products directly.</p>
      </div>
      <button id="new-store-btn" class="bg-brand-500 hover:bg-brand-600 text-white font-medium px-4 py-2.5 rounded-lg text-sm transition">
        <i class="fas fa-plus mr-1.5"></i>Connect Store
      </button>
    </div>
    <div id="stores-list" class="grid md:grid-cols-2 gap-4 min-h-[200px]"></div>

    <!-- Connect Store Modal -->
    <div id="store-modal" class="hidden fixed inset-0 bg-black/40 z-[90] flex items-center justify-center p-4">
      <div class="bg-white rounded-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
        <div class="flex items-center justify-between px-6 py-4 border-b border-gray-100 sticky top-0 bg-white z-10">
          <h3 class="font-semibold text-navy-900">Connect a Store</h3>
          <button id="close-store-modal-btn" class="text-gray-400 hover:text-gray-600"><i class="fas fa-times text-lg"></i></button>
        </div>
        <form id="store-form" class="p-6 space-y-4">
          <div>
            <label class="text-sm font-medium text-navy-700 block mb-1.5">Platform *</label>
            <select name="platform" id="platform-select" required class="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm"></select>
            <p id="platform-help-text" class="text-xs text-gray-400 mt-1.5"></p>
          </div>
          <div>
            <label class="text-sm font-medium text-navy-700 block mb-1.5">Store Name *</label>
            <input name="store_name" required type="text" placeholder="My Shopify Store" class="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm" />
          </div>
          <div>
            <label class="text-sm font-medium text-navy-700 block mb-1.5">Store URL / Domain</label>
            <input name="store_url" type="text" placeholder="my-store.myshopify.com" class="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm" />
          </div>
          <div id="field-access-token">
            <label class="text-sm font-medium text-navy-700 block mb-1.5">Admin API Access Token</label>
            <input name="access_token" type="text" class="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm" />
          </div>
          <div id="field-api-keys" class="grid grid-cols-2 gap-3">
            <div>
              <label class="text-sm font-medium text-navy-700 block mb-1.5">API / Consumer Key</label>
              <input name="api_key" type="text" class="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm" />
            </div>
            <div>
              <label class="text-sm font-medium text-navy-700 block mb-1.5">API / Consumer Secret</label>
              <input name="api_secret" type="text" class="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm" />
            </div>
          </div>
          <div class="flex gap-3 pt-2">
            <button type="submit" class="flex-1 bg-brand-500 hover:bg-brand-600 text-white font-semibold py-2.5 rounded-lg transition">Connect Store</button>
            <button type="button" id="cancel-store-modal-btn" class="px-5 py-2.5 border border-gray-200 rounded-lg text-navy-700 hover:bg-gray-50">Cancel</button>
          </div>
        </form>
      </div>
    </div>`

  return c.html(
    layout(dashShell(user, 'stores', inner), {
      title: 'Connected Stores',
      pageScript: '/static/js/dashboard-stores.js'
    })
  )
})

pages.get('/dashboard/listings', async (c) => {
  const user = c.get('user')
  if (!user) return c.redirect('/login?redirect=/dashboard/listings')

  const inner = `
    <div class="flex items-center justify-between mb-5">
      <div>
        <h1 class="font-display font-700 text-xl text-navy-900">Listings</h1>
        <p class="text-sm text-gray-500 mt-1">Products listed on your connected stores and their sync status.</p>
      </div>
    </div>
    <div id="listings-table" class="bg-white rounded-xl border border-gray-100 overflow-hidden min-h-[200px]"></div>`

  return c.html(
    layout(dashShell(user, 'listings', inner), {
      title: 'Listings',
      pageScript: '/static/js/dashboard-listings.js'
    })
  )
})

pages.get('/dashboard/profile', async (c) => {
  const user = c.get('user')
  if (!user || !['manufacturer', 'wholesaler'].includes(user.role)) return c.redirect('/login?redirect=/dashboard/profile')

  const inner = `
    <h1 class="font-display font-700 text-xl text-navy-900 mb-5">Company Profile</h1>
    <div id="profile-form-container" class="bg-white rounded-xl border border-gray-100 p-6 min-h-[300px]"></div>`

  return c.html(
    layout(dashShell(user, 'profile', inner), { title: 'Company Profile', pageScript: '/static/js/dashboard-profile.js' })
  )
})

export default pages
