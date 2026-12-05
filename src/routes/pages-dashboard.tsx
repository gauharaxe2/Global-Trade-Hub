import { Hono } from 'hono'
import { layout } from '../lib/layout'
import type { AppBindings, AppVariables } from '../lib/middleware'

const pages = new Hono<{ Bindings: AppBindings; Variables: AppVariables }>()

function dashShell(user: any, activeKey: string, inner: string): string {
  const isSeller = ['manufacturer', 'wholesaler'].includes(user.role)
  const isDropshipper = user.role === 'dropshipper'
  const safeName = String(user.full_name || 'User')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
  const initial = (String(user.full_name || 'U')[0] || 'U').toUpperCase()

  const sellerLinks = `
    <a href="/dashboard" class="dash-link ${activeKey === 'overview' ? 'dash-active' : ''}"><i class="fas fa-gauge w-5"></i>Overview</a>
    <a href="/dashboard/products" class="dash-link ${activeKey === 'products' ? 'dash-active' : ''}"><i class="fas fa-boxes-stacked w-5"></i>My Products</a>
    <a href="/dashboard/orders" class="dash-link ${activeKey === 'orders' ? 'dash-active' : ''}"><i class="fas fa-box w-5"></i>Orders</a>
    <a href="/dashboard/rfqs" class="dash-link ${activeKey === 'rfqs' ? 'dash-active' : ''}"><i class="fas fa-file-invoice w-5"></i>RFQ Requests</a>
    <a href="/messages" class="dash-link"><i class="fas fa-comments w-5"></i>Messages</a>
    <a href="/dashboard/stores" class="dash-link ${activeKey === 'stores' ? 'dash-active' : ''}"><i class="fas fa-plug w-5"></i>Connected Stores</a>
    <a href="/dashboard/listings" class="dash-link ${activeKey === 'listings' ? 'dash-active' : ''}"><i class="fas fa-tags w-5"></i>Multi-Channel Listings</a>
    <a href="/dashboard/profile" class="dash-link ${activeKey === 'profile' ? 'dash-active' : ''}"><i class="fas fa-building w-5"></i>Company Profile</a>
  `
  const dropshipperLinks = `
    <a href="/dashboard" class="dash-link ${activeKey === 'overview' ? 'dash-active' : ''}"><i class="fas fa-gauge w-5"></i>Overview</a>
    <a href="/dashboard/products" class="dash-link ${activeKey === 'products' ? 'dash-active' : ''}"><i class="fas fa-boxes-stacked w-5"></i>My Products</a>
    <a href="/sourcing" class="dash-link ${activeKey === 'sourcing' ? 'dash-active' : ''}"><i class="fas fa-magnifying-glass-dollar w-5"></i>Product Sourcing</a>
    <a href="/dashboard/stores" class="dash-link ${activeKey === 'stores' ? 'dash-active' : ''}"><i class="fas fa-plug w-5"></i>Connected Stores</a>
    <a href="/dashboard/listings" class="dash-link ${activeKey === 'listings' ? 'dash-active' : ''}"><i class="fas fa-tags w-5"></i>Multi-Channel Listings</a>
    <a href="/orders" class="dash-link"><i class="fas fa-box w-5"></i>My Orders</a>
    <a href="/rfq/my" class="dash-link"><i class="fas fa-file-invoice w-5"></i>My RFQs</a>
    <a href="/messages" class="dash-link"><i class="fas fa-comments w-5"></i>Messages</a>
    <a href="/wishlist" class="dash-link"><i class="fas fa-heart w-5"></i>Wishlist</a>
  `
  const buyerLinks = `
    <a href="/dashboard" class="dash-link ${activeKey === 'overview' ? 'dash-active' : ''}"><i class="fas fa-gauge w-5"></i>Overview</a>
    <a href="/orders" class="dash-link"><i class="fas fa-box w-5"></i>My Orders</a>
    <a href="/rfq/my" class="dash-link"><i class="fas fa-file-invoice w-5"></i>My RFQs</a>
    <a href="/messages" class="dash-link"><i class="fas fa-comments w-5"></i>Messages</a>
    <a href="/wishlist" class="dash-link"><i class="fas fa-heart w-5"></i>Wishlist</a>
    <a href="/sourcing" class="dash-link ${activeKey === 'sourcing' ? 'dash-active' : ''}"><i class="fas fa-magnifying-glass-dollar w-5"></i>Product Sourcing</a>
    <a href="/dashboard/stores" class="dash-link ${activeKey === 'stores' ? 'dash-active' : ''}"><i class="fas fa-plug w-5"></i>Connected Stores</a>
    <a href="/dashboard/listings" class="dash-link ${activeKey === 'listings' ? 'dash-active' : ''}"><i class="fas fa-tags w-5"></i>Multi-Channel Listings</a>
  `
  const navHtml = isSeller ? sellerLinks : isDropshipper ? dropshipperLinks : buyerLinks
  return `
  <div class="max-w-7xl mx-auto px-4 py-6">
    <div class="lg:hidden flex gap-1.5 overflow-x-auto pb-3 mb-4 border-b border-gray-100">
      <a href="/dashboard" class="shrink-0 px-3 py-1.5 rounded-lg text-xs font-medium ${activeKey === 'overview' ? 'bg-brand-500 text-white' : 'bg-white border border-gray-200 text-navy-700'}">Overview</a>
      ${isSeller || isDropshipper ? `<a href="/dashboard/products" class="shrink-0 px-3 py-1.5 rounded-lg text-xs font-medium ${activeKey === 'products' ? 'bg-brand-500 text-white' : 'bg-white border border-gray-200 text-navy-700'}">My Products</a>` : ''}
      <a href="/dashboard/stores" class="shrink-0 px-3 py-1.5 rounded-lg text-xs font-medium ${activeKey === 'stores' ? 'bg-brand-500 text-white' : 'bg-white border border-gray-200 text-navy-700'}">Stores</a>
      <a href="/dashboard/listings" class="shrink-0 px-3 py-1.5 rounded-lg text-xs font-medium ${activeKey === 'listings' ? 'bg-brand-500 text-white' : 'bg-white border border-gray-200 text-navy-700'}">Listings</a>
    </div>
    <div class="grid lg:grid-cols-[240px_1fr] gap-6">
      <aside class="hidden lg:block">
        <div class="bg-white rounded-xl border border-gray-100 p-4 sticky top-20">
          <div class="flex items-center gap-3 px-2 py-3 mb-2 border-b border-gray-50">
            <div class="w-10 h-10 rounded-full bg-navy-700 text-white flex items-center justify-center font-bold">${initial}</div>
            <div class="min-w-0">
              <p class="text-sm font-semibold text-navy-800 truncate">${safeName}</p>
              <p class="text-xs text-gray-400 capitalize">${user.role}</p>
            </div>
          </div>
          <nav class="flex flex-col gap-1 mt-2">
            ${navHtml}
          </nav>
        </div>
      </aside>
      <div class="min-w-0">${inner}</div>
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
      pageScript: '/static/js/dashboard-overview.js',
    })
  )
})

pages.get('/dashboard/products', async (c) => {
  const user = c.get('user')
  if (!user || !['manufacturer', 'wholesaler', 'dropshipper'].includes(user.role)) {
    return c.redirect('/login?redirect=/dashboard/products')
  }

  const roleSubtitle =
    user.role === 'dropshipper'
      ? 'Create optimized listings, import products from Shopify, eBay, or CJdropshipping, and push directly to your connected stores.'
      : user.role === 'manufacturer'
        ? 'Publish factory-direct listings with bulk price tiers, SEO optimization, and one-click sync to Shopify, eBay & CJdropshipping.'
        : 'Manage wholesale catalog listings with volume tiers, margin tools, and bidirectional store sync.'

  const inner = `
    <div class="flex flex-wrap items-start justify-between gap-3 mb-5">
      <div>
        <h1 class="font-display font-700 text-xl text-navy-900">My Products &amp; Listing Studio</h1>
        <p class="text-sm text-gray-500 mt-1">${roleSubtitle}</p>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <a href="/dashboard/stores?import=1" class="border border-gray-200 bg-white hover:bg-gray-50 text-navy-700 font-medium px-3.5 py-2.5 rounded-lg text-sm transition">
          <i class="fas fa-cloud-arrow-down mr-1.5 text-brand-500"></i>Import from Store
        </a>
        <button id="new-product-btn" class="bg-brand-500 hover:bg-brand-600 text-white font-medium px-4 py-2.5 rounded-lg text-sm transition">
          <i class="fas fa-plus mr-1.5"></i>Create Optimized Listing
        </button>
      </div>
    </div>

    <div id="products-stats" class="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5"></div>
    <div id="products-table" data-user-role="${user.role}" class="bg-white rounded-xl border border-gray-100 overflow-hidden min-h-[300px]"></div>

    <!-- Full Optimized Product Listing Modal -->
    <div id="product-modal" class="hidden fixed inset-0 bg-black/50 z-[90] flex items-center justify-center p-3 sm:p-4">
      <div class="bg-white rounded-2xl w-full max-w-4xl max-h-[92vh] overflow-y-auto shadow-2xl">
        <div class="flex items-center justify-between px-6 py-4 border-b border-gray-100 sticky top-0 bg-white z-20">
          <div>
            <h3 id="modal-title" class="font-display font-700 text-lg text-navy-900">Create Optimized Listing</h3>
            <p class="text-xs text-gray-500">Tailored for Axe's Era Trade HUB, Shopify, eBay &amp; CJdropshipping</p>
          </div>
          <button id="close-modal-btn" type="button" class="text-gray-400 hover:text-gray-600 p-1"><i class="fas fa-times text-lg"></i></button>
        </div>

        <form id="product-form" class="p-6">
          <input type="hidden" name="id" />
          <div class="grid lg:grid-cols-[1fr_280px] gap-6">
            <!-- Main Fields -->
            <div class="space-y-4">
              <div>
                <div class="flex items-center justify-between mb-1.5">
                  <label class="text-sm font-medium text-navy-700">Product Title *</label>
                  <button type="button" id="optimize-copy-btn" class="text-xs font-semibold text-brand-600 hover:text-brand-700 bg-brand-50 hover:bg-brand-100 px-2.5 py-1 rounded-md transition">
                    <i class="fas fa-wand-magic-sparkles mr-1"></i>Optimize Title &amp; Copy
                  </button>
                </div>
                <input name="title" id="pf-title" required maxlength="200" type="text" placeholder="e.g. Wireless ANC Bluetooth 5.3 Headphones - Foldable 40H Battery OEM" class="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm focus:border-brand-500 focus:outline-none" />
                <div id="title-char-counters" class="flex flex-wrap gap-3 text-[11px] text-gray-500 mt-1.5">
                  <span>eBay: <strong id="cnt-ebay">0/80</strong></span>
                  <span>Shopify SEO: <strong id="cnt-shopify">0/70</strong></span>
                  <span>Hub / CJ: <strong id="cnt-hub">0/200</strong></span>
                </div>
              </div>

              <div class="grid sm:grid-cols-2 gap-3">
                <div>
                  <label class="text-sm font-medium text-navy-700 block mb-1.5">Category</label>
                  <select name="category_id" id="modal-category-select" class="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm"></select>
                </div>
                <div>
                  <label class="text-sm font-medium text-navy-700 block mb-1.5">SKU / Model Number</label>
                  <input name="model_number" id="pf-sku" maxlength="80" type="text" placeholder="e.g. AXE-WH530-BLK" class="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm" />
                </div>
              </div>

              <div>
                <label class="text-sm font-medium text-navy-700 block mb-1.5">Primary Image URL (HTTPS)</label>
                <div class="flex gap-3 items-center">
                  <input name="main_image" id="pf-image" type="text" placeholder="https://example.com/product.jpg" class="flex-1 border border-gray-200 rounded-lg px-3 py-2.5 text-sm" />
                  <div id="pf-image-preview" class="w-12 h-12 rounded-lg border border-gray-200 bg-gray-50 flex items-center justify-center overflow-hidden shrink-0 text-gray-300">
                    <i class="fas fa-image"></i>
                  </div>
                </div>
              </div>

              <div>
                <label class="text-sm font-medium text-navy-700 block mb-1.5">Description &amp; Specifications</label>
                <textarea name="description" id="pf-description" rows="5" placeholder="Describe key features, dimensions, materials, packaging, lead time, and warranty. Use • bullet lines for clean Shopify/eBay HTML formatting." class="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm"></textarea>
              </div>

              <div>
                <label class="text-sm font-medium text-navy-700 block mb-1.5">Search Tags / Keywords <span class="text-xs font-normal text-gray-400">(comma-separated, synced to Shopify/WooCommerce)</span></label>
                <input name="tags" id="pf-tags" maxlength="400" type="text" placeholder="bluetooth headphones, anc, wireless, wholesale, dropshipping" class="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm" />
              </div>

              <!-- Pricing & MOQ -->
              <div class="bg-slate-50 border border-slate-200/80 rounded-xl p-4 space-y-3">
                <div class="flex items-center justify-between">
                  <h4 class="text-xs font-bold uppercase tracking-wider text-navy-700">Pricing, MOQ &amp; Margin Calculator</h4>
                  <button type="button" id="toggle-calc-btn" class="text-xs text-brand-600 font-medium hover:underline">
                    <i class="fas fa-calculator mr-1"></i>Calculate Price
                  </button>
                </div>

                <!-- Interactive Markup / Fee Calculator -->
                <div id="margin-calc-box" class="hidden bg-white border border-gray-200 rounded-lg p-3 space-y-2.5">
                  <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                    <div>
                      <label class="text-gray-500 block mb-1">Unit Cost ($)</label>
                      <input type="number" step="0.01" min="0" id="calc-cost" placeholder="12.00" class="w-full border border-gray-200 rounded px-2 py-1.5" />
                    </div>
                    <div>
                      <label class="text-gray-500 block mb-1">Shipping ($)</label>
                      <input type="number" step="0.01" min="0" id="calc-ship" value="0" class="w-full border border-gray-200 rounded px-2 py-1.5" />
                    </div>
                    <div>
                      <label class="text-gray-500 block mb-1">Markup Type</label>
                      <select id="calc-type" class="w-full border border-gray-200 rounded px-2 py-1.5">
                        <option value="percent">% Markup</option>
                        <option value="multiplier">Multiplier (x)</option>
                        <option value="fixed">Fixed (+$)</option>
                      </select>
                    </div>
                    <div>
                      <label class="text-gray-500 block mb-1">Value</label>
                      <input type="number" step="0.1" id="calc-val" value="45" class="w-full border border-gray-200 rounded px-2 py-1.5" />
                    </div>
                  </div>
                  <div class="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-gray-100 text-xs">
                    <div class="flex items-center gap-2">
                      <select id="calc-platform" class="border border-gray-200 rounded px-2 py-1">
                        <option value="hub">Hub / Direct (0% fee)</option>
                        <option value="shopify">Shopify (2.9% + $0.30)</option>
                        <option value="ebay">eBay (13.25% + $0.30)</option>
                        <option value="cjdropshipping">CJdropshipping (0%)</option>
                      </select>
                      <label class="flex items-center gap-1 text-gray-600 cursor-pointer">
                        <input type="checkbox" id="calc-99" class="rounded text-brand-500" /> .99
                      </label>
                    </div>
                    <div id="calc-output" class="font-medium text-navy-800">Enter unit cost</div>
                    <button type="button" id="apply-calc-btn" class="bg-navy-800 hover:bg-navy-900 text-white px-2.5 py-1 rounded text-xs font-medium">Apply Price</button>
                  </div>
                </div>

                <div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label class="text-xs font-medium text-navy-700 block mb-1">Price Min ($) *</label>
                    <input name="price_min" id="pf-price-min" required type="number" step="0.01" min="0" class="w-full bg-white border border-gray-200 rounded-lg px-3 py-2 text-sm" />
                  </div>
                  <div>
                    <label class="text-xs font-medium text-navy-700 block mb-1">Price Max / MSRP ($)</label>
                    <input name="price_max" id="pf-price-max" type="number" step="0.01" min="0" class="w-full bg-white border border-gray-200 rounded-lg px-3 py-2 text-sm" />
                  </div>
                  <div>
                    <label class="text-xs font-medium text-navy-700 block mb-1">MOQ</label>
                    <input name="min_order_qty" id="pf-moq" type="number" min="1" value="1" class="w-full bg-white border border-gray-200 rounded-lg px-3 py-2 text-sm" />
                  </div>
                  <div>
                    <label class="text-xs font-medium text-navy-700 block mb-1">Unit</label>
                    <input name="unit" id="pf-unit" type="text" value="piece" class="w-full bg-white border border-gray-200 rounded-lg px-3 py-2 text-sm" />
                  </div>
                </div>

                <!-- Bulk Price Tiers -->
                <div>
                  <div class="flex items-center justify-between mb-1.5">
                    <span class="text-xs font-medium text-navy-700">Bulk Volume Price Tiers <span class="text-gray-400 font-normal">(optional, great for wholesale/OEM)</span></span>
                    <button type="button" id="add-tier-btn" class="text-xs text-brand-600 hover:underline font-medium">+ Add Tier</button>
                  </div>
                  <div id="price-tiers-list" class="space-y-2"></div>
                </div>
              </div>

              <div class="grid sm:grid-cols-3 gap-3">
                <div>
                  <label class="text-sm font-medium text-navy-700 block mb-1.5">Origin Country</label>
                  <input name="origin_country" id="pf-origin" type="text" placeholder="e.g. China, USA, Germany" class="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm" />
                </div>
                <div>
                  <label class="text-sm font-medium text-navy-700 block mb-1.5">Supply Ability</label>
                  <input name="supply_ability" id="pf-supply" type="text" placeholder="e.g. 50,000 pcs/month" class="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm" />
                </div>
                <div>
                  <label class="text-sm font-medium text-navy-700 block mb-1.5">Listing Status</label>
                  <select name="status" id="pf-status" class="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm">
                    <option value="active">Active (Live on Hub)</option>
                    <option value="draft">Draft (Hidden)</option>
                    <option value="archived">Archived</option>
                  </select>
                </div>
              </div>

              <label class="flex items-center gap-2 text-sm text-navy-700 cursor-pointer">
                <input type="checkbox" name="dropship_available" id="pf-dropship" class="rounded text-brand-500" checked />
                Enable Single-Unit Dropshipping (visible in Product Sourcing hub)
              </label>

              <!-- Direct Push to Connected Stores -->
              <div id="direct-push-section" class="border border-brand-200 bg-brand-50/40 rounded-xl p-4">
                <div class="flex items-center justify-between mb-2">
                  <span class="text-xs font-bold uppercase tracking-wider text-navy-800">
                    <i class="fas fa-paper-plane mr-1.5 text-brand-500"></i>Direct Cross-List to Connected Stores
                  </span>
                  <a href="/dashboard/stores" class="text-xs text-brand-600 hover:underline">Manage Stores</a>
                </div>
                <div id="modal-stores-checklist" class="space-y-1.5 text-sm text-gray-600">
                  <p class="text-xs text-gray-400">Loading connected stores...</p>
                </div>
              </div>
            </div>

            <!-- Right Rail: Live Quality Score -->
            <div class="space-y-4">
              <div class="bg-slate-50 border border-slate-200 rounded-xl p-4 sticky top-20">
                <div class="flex items-center justify-between mb-2">
                  <span class="text-xs font-bold uppercase tracking-wider text-navy-700">Listing Quality</span>
                  <span id="quality-grade-badge" class="text-xs font-semibold px-2 py-0.5 rounded bg-gray-200 text-gray-700">Needs Work</span>
                </div>
                <div class="flex items-end gap-1.5 mb-2">
                  <span id="quality-score-num" class="text-3xl font-display font-700 text-navy-900">0</span>
                  <span class="text-xs text-gray-400 mb-1">/ 100</span>
                </div>
                <div class="w-full h-2 bg-gray-200 rounded-full overflow-hidden mb-3">
                  <div id="quality-score-bar" class="h-full bg-brand-500 transition-all duration-200" style="width:0%"></div>
                </div>
                <ul id="quality-checks-list" class="space-y-1.5 text-xs"></ul>
                <div id="optimize-warnings" class="hidden mt-3 p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-800 space-y-1"></div>
              </div>
            </div>
          </div>

          <div class="flex flex-wrap gap-3 pt-5 mt-5 border-t border-gray-100">
            <button type="submit" id="save-product-btn" class="flex-1 bg-brand-500 hover:bg-brand-600 text-white font-semibold py-2.5 px-4 rounded-lg transition text-sm">
              Save Listing
            </button>
            <button type="button" id="cancel-modal-btn" class="px-5 py-2.5 border border-gray-200 rounded-lg text-navy-700 hover:bg-gray-50 text-sm">Cancel</button>
          </div>
        </form>
      </div>
    </div>

    <!-- Quick Push Single Product to Connected Stores Modal -->
    <div id="push-modal" class="hidden fixed inset-0 bg-black/50 z-[95] flex items-center justify-center p-4">
      <div class="bg-white rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden">
        <div class="flex items-center justify-between px-6 py-4 border-b border-gray-100">
          <h3 class="font-semibold text-navy-900"><i class="fas fa-paper-plane text-brand-500 mr-2"></i>Push Product to Stores</h3>
          <button id="close-push-modal-btn" type="button" class="text-gray-400 hover:text-gray-600"><i class="fas fa-times"></i></button>
        </div>
        <form id="push-form" class="p-6 space-y-4">
          <input type="hidden" id="push-product-id" />
          <p id="push-product-name" class="text-sm font-semibold text-navy-800 bg-slate-50 px-3 py-2 rounded-lg"></p>
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="text-xs font-medium text-navy-700 block mb-1">Retail Price on Store ($)</label>
              <input id="push-price" type="number" step="0.01" min="0" required class="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm" />
            </div>
            <div>
              <label class="text-xs font-medium text-navy-700 block mb-1">Inventory Qty</label>
              <input id="push-qty" type="number" min="1" value="50" class="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm" />
            </div>
          </div>
          <div>
            <label class="text-xs font-medium text-navy-700 block mb-1">Custom Title (optional — auto-trimmed to 80 chars for eBay)</label>
            <input id="push-title" type="text" maxlength="200" class="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm" />
          </div>
          <div>
            <label class="text-xs font-medium text-navy-700 block mb-1.5">Select Target Platforms</label>
            <div id="push-stores-list" class="space-y-2"></div>
          </div>
          <div class="flex gap-3 pt-2">
            <button type="submit" id="push-submit-btn" class="flex-1 bg-brand-500 hover:bg-brand-600 text-white font-semibold py-2.5 rounded-lg text-sm transition">
              Push Live Now
            </button>
            <button type="button" id="push-queue-btn" class="px-4 py-2.5 border border-gray-200 rounded-lg text-navy-700 hover:bg-gray-50 text-sm">
              Queue Only
            </button>
          </div>
        </form>
      </div>
    </div>`

  return c.html(
    layout(dashShell(user, 'products', inner), {
      title: 'My Products & Listing Studio',
      pageScript: '/static/js/dashboard-products.js',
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
    <div class="flex flex-wrap items-start justify-between gap-3 mb-5">
      <div>
        <h1 class="font-display font-700 text-xl text-navy-900">Connected Stores &amp; Channels</h1>
        <p class="text-sm text-gray-500 mt-1">Two-way connectivity with <strong>Shopify</strong>, <strong>eBay</strong>, and <strong>CJdropshipping</strong> — push listings out or import products into Axe's Era Trade HUB.</p>
      </div>
      <button id="new-store-btn" class="bg-brand-500 hover:bg-brand-600 text-white font-medium px-4 py-2.5 rounded-lg text-sm transition">
        <i class="fas fa-plus mr-1.5"></i>Connect Store
      </button>
    </div>

    <!-- Featured Quick-Connect Channels -->
    <div class="grid sm:grid-cols-3 gap-3 mb-6">
      <div class="bg-white rounded-xl border border-gray-200 p-4 flex flex-col justify-between">
        <div>
          <div class="flex items-center justify-between mb-2">
            <span class="w-9 h-9 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center text-lg"><i class="fa-brands fa-shopify"></i></span>
            <span class="text-[11px] font-semibold px-2 py-0.5 rounded bg-emerald-50 text-emerald-700">2-Way Sync</span>
          </div>
          <h3 class="font-semibold text-navy-900 text-sm">Shopify</h3>
          <p class="text-xs text-gray-500 mt-0.5">Push listings &amp; import products via Admin REST API.</p>
        </div>
        <button type="button" data-quick-connect="shopify" class="mt-3 w-full text-xs font-semibold py-2 rounded-lg border border-emerald-200 text-emerald-700 hover:bg-emerald-50 transition">
          Connect Shopify
        </button>
      </div>
      <div class="bg-white rounded-xl border border-gray-200 p-4 flex flex-col justify-between">
        <div>
          <div class="flex items-center justify-between mb-2">
            <span class="w-9 h-9 rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center text-lg"><i class="fa-brands fa-ebay"></i></span>
            <span class="text-[11px] font-semibold px-2 py-0.5 rounded bg-blue-50 text-blue-700">2-Way Sync</span>
          </div>
          <h3 class="font-semibold text-navy-900 text-sm">eBay</h3>
          <p class="text-xs text-gray-500 mt-0.5">Production &amp; Sandbox Sell Inventory API (80-char SEO ready).</p>
        </div>
        <button type="button" data-quick-connect="ebay" class="mt-3 w-full text-xs font-semibold py-2 rounded-lg border border-blue-200 text-blue-700 hover:bg-blue-50 transition">
          Connect eBay
        </button>
      </div>
      <div class="bg-white rounded-xl border border-gray-200 p-4 flex flex-col justify-between">
        <div>
          <div class="flex items-center justify-between mb-2">
            <span class="w-9 h-9 rounded-lg bg-orange-50 text-orange-700 flex items-center justify-center text-lg"><i class="fa-solid fa-boxes-packing"></i></span>
            <span class="text-[11px] font-semibold px-2 py-0.5 rounded bg-orange-50 text-orange-700">2-Way Sync</span>
          </div>
          <h3 class="font-semibold text-navy-900 text-sm">CJdropshipping</h3>
          <p class="text-xs text-gray-500 mt-0.5">Import CJ catalog &amp; submit sourcing/listing requests (API v2.0).</p>
        </div>
        <button type="button" data-quick-connect="cjdropshipping" class="mt-3 w-full text-xs font-semibold py-2 rounded-lg border border-orange-200 text-orange-700 hover:bg-orange-50 transition">
          Connect CJdropshipping
        </button>
      </div>
    </div>

    <div id="stores-list" class="grid md:grid-cols-2 gap-4 min-h-[200px]"></div>

    <!-- Security Note -->
    <p class="text-xs text-gray-400 mt-5 flex items-center gap-1.5">
      <i class="fas fa-shield-halved text-gray-400"></i>
      For your security, store API tokens and secrets are held in session memory only and never stored in Firestore. Re-enter a token anytime with the Key button if a server restarts.
    </p>

    <!-- Connect Store Modal -->
    <div id="store-modal" class="hidden fixed inset-0 bg-black/50 z-[90] flex items-center justify-center p-4">
      <div class="bg-white rounded-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto shadow-2xl">
        <div class="flex items-center justify-between px-6 py-4 border-b border-gray-100 sticky top-0 bg-white z-10">
          <h3 class="font-semibold text-navy-900">Connect a Store or Sourcing Channel</h3>
          <button id="close-store-modal-btn" type="button" class="text-gray-400 hover:text-gray-600"><i class="fas fa-times text-lg"></i></button>
        </div>
        <form id="store-form" class="p-6 space-y-4">
          <div>
            <label class="text-sm font-medium text-navy-700 block mb-1.5">Platform *</label>
            <select name="platform" id="platform-select" required class="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm"></select>
            <p id="platform-help-text" class="text-xs text-gray-500 mt-1.5 bg-slate-50 rounded-lg p-2.5 border border-slate-100"></p>
          </div>
          <div>
            <label class="text-sm font-medium text-navy-700 block mb-1.5">Connection Label / Store Name *</label>
            <input name="store_name" id="sf-store-name" required type="text" placeholder="My Shopify Store" class="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm" />
          </div>
          <div id="field-store-url">
            <label id="label-store-url" class="text-sm font-medium text-navy-700 block mb-1.5">Store URL / Domain</label>
            <input name="store_url" id="sf-store-url" type="text" placeholder="my-store.myshopify.com" class="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm" />
          </div>
          <label id="field-ebay-sandbox" class="hidden flex items-center gap-2 text-xs text-navy-700 cursor-pointer bg-blue-50/70 px-3 py-2 rounded-lg border border-blue-100">
            <input type="checkbox" name="sandbox" id="sf-sandbox" class="rounded text-blue-600" />
            Use eBay Sandbox environment (<code>api.sandbox.ebay.com</code>)
          </label>
          <div id="field-access-token">
            <label id="label-access-token" class="text-sm font-medium text-navy-700 block mb-1.5">Admin API Access Token</label>
            <input name="access_token" id="sf-access-token" type="password" autocomplete="off" placeholder="Paste token..." class="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm" />
          </div>
          <div id="field-api-keys" class="grid grid-cols-2 gap-3">
            <div>
              <label id="label-api-key" class="text-sm font-medium text-navy-700 block mb-1.5">API / Consumer Key</label>
              <input name="api_key" id="sf-api-key" type="text" autocomplete="off" class="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm" />
            </div>
            <div>
              <label id="label-api-secret" class="text-sm font-medium text-navy-700 block mb-1.5">API / Consumer Secret</label>
              <input name="api_secret" id="sf-api-secret" type="password" autocomplete="off" class="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm" />
            </div>
          </div>
          <div class="flex gap-3 pt-2">
            <button type="submit" id="store-submit-btn" class="flex-1 bg-brand-500 hover:bg-brand-600 text-white font-semibold py-2.5 rounded-lg transition text-sm">Test &amp; Connect</button>
            <button type="button" id="cancel-store-modal-btn" class="px-5 py-2.5 border border-gray-200 rounded-lg text-navy-700 hover:bg-gray-50 text-sm">Cancel</button>
          </div>
        </form>
      </div>
    </div>

    <!-- Refresh Session Credentials Modal -->
    <div id="creds-modal" class="hidden fixed inset-0 bg-black/50 z-[95] flex items-center justify-center p-4">
      <div class="bg-white rounded-2xl w-full max-w-md shadow-2xl overflow-hidden">
        <div class="flex items-center justify-between px-6 py-4 border-b border-gray-100">
          <h3 class="font-semibold text-navy-900">Update Session Credentials</h3>
          <button id="close-creds-modal-btn" type="button" class="text-gray-400 hover:text-gray-600"><i class="fas fa-times"></i></button>
        </div>
        <form id="creds-form" class="p-6 space-y-3">
          <input type="hidden" id="cf-store-id" />
          <input type="hidden" id="cf-platform" />
          <p id="cf-store-label" class="text-xs text-gray-500"></p>
          <div id="cf-token-wrap">
            <label id="cf-token-label" class="text-xs font-medium text-navy-700 block mb-1">Access Token</label>
            <input id="cf-access-token" type="password" autocomplete="off" class="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm" />
          </div>
          <div id="cf-keys-wrap" class="grid grid-cols-2 gap-3">
            <div>
              <label id="cf-key-label" class="text-xs font-medium text-navy-700 block mb-1">API Key / Email</label>
              <input id="cf-api-key" type="text" autocomplete="off" class="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm" />
            </div>
            <div>
              <label id="cf-secret-label" class="text-xs font-medium text-navy-700 block mb-1">API Secret</label>
              <input id="cf-api-secret" type="password" autocomplete="off" class="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm" />
            </div>
          </div>
          <div class="flex gap-2 pt-2">
            <button type="submit" id="cf-submit-btn" class="flex-1 bg-brand-500 hover:bg-brand-600 text-white font-semibold py-2 rounded-lg text-sm">Save &amp; Test</button>
            <button type="button" id="cancel-creds-modal-btn" class="px-4 py-2 border border-gray-200 rounded-lg text-sm">Cancel</button>
          </div>
        </form>
      </div>
    </div>

    <!-- Import Products FROM External Store Modal -->
    <div id="import-modal" class="hidden fixed inset-0 bg-black/50 z-[95] flex items-center justify-center p-3 sm:p-4">
      <div class="bg-white rounded-2xl w-full max-w-4xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden">
        <div class="flex items-center justify-between px-6 py-4 border-b border-gray-100 shrink-0">
          <div>
            <h3 id="import-modal-title" class="font-display font-700 text-lg text-navy-900">Import Products to Axe's Era Trade HUB</h3>
            <p class="text-xs text-gray-500">Pull live products from your connected platform and publish directly to your catalog.</p>
          </div>
          <button id="close-import-modal-btn" type="button" class="text-gray-400 hover:text-gray-600"><i class="fas fa-times text-lg"></i></button>
        </div>

        <div class="px-6 py-3 bg-slate-50 border-b border-gray-100 flex flex-wrap items-end gap-3 shrink-0">
          <div class="flex-1 min-w-[200px]">
            <label class="text-[11px] font-medium text-gray-500 block mb-1">Search Remote Catalog</label>
            <div class="flex gap-2">
              <input id="import-search-input" type="text" placeholder="Keyword or title..." class="flex-1 bg-white border border-gray-200 rounded-lg px-3 py-2 text-sm" />
              <button type="button" id="import-search-btn" class="bg-navy-800 hover:bg-navy-900 text-white px-4 py-2 rounded-lg text-sm font-medium">
                <i class="fas fa-search mr-1"></i>Fetch
              </button>
            </div>
          </div>
          <div class="w-40">
            <label class="text-[11px] font-medium text-gray-500 block mb-1">Target Category</label>
            <select id="import-category" class="w-full bg-white border border-gray-200 rounded-lg px-2.5 py-2 text-xs"></select>
          </div>
          <div class="w-28">
            <label class="text-[11px] font-medium text-gray-500 block mb-1">Markup Rule</label>
            <select id="import-markup-type" class="w-full bg-white border border-gray-200 rounded-lg px-2 py-2 text-xs">
              <option value="percent">% Markup</option>
              <option value="multiplier">Multiplier</option>
              <option value="fixed">Fixed (+$)</option>
            </select>
          </div>
          <div class="w-20">
            <label class="text-[11px] font-medium text-gray-500 block mb-1">Value</label>
            <input id="import-markup-val" type="number" step="0.1" value="0" class="w-full bg-white border border-gray-200 rounded-lg px-2.5 py-2 text-xs" />
          </div>
        </div>

        <div id="import-results-container" class="p-6 overflow-y-auto flex-1 min-h-[260px]"></div>

        <div class="px-6 py-4 border-t border-gray-100 bg-white flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div class="flex items-center gap-4 text-xs text-gray-600">
            <label class="flex items-center gap-1.5 cursor-pointer">
              <input type="checkbox" id="import-select-all" class="rounded text-brand-500" /> Select all
            </label>
            <label class="flex items-center gap-1.5 cursor-pointer">
              <input type="checkbox" id="import-round-99" class="rounded text-brand-500" /> Round to .99
            </label>
            <span id="import-selected-count" class="font-semibold text-navy-800">0 selected</span>
          </div>
          <div class="flex items-center gap-2">
            <select id="import-status" class="border border-gray-200 rounded-lg px-2.5 py-2 text-xs">
              <option value="active">Publish Active</option>
              <option value="draft">Import as Draft</option>
            </select>
            <button type="button" id="import-submit-btn" disabled class="bg-brand-500 hover:bg-brand-600 disabled:opacity-40 text-white font-semibold px-5 py-2 rounded-lg text-sm transition">
              Import Selected
            </button>
          </div>
        </div>
      </div>
    </div>`

  return c.html(
    layout(dashShell(user, 'stores', inner), {
      title: 'Connected Stores',
      pageScript: '/static/js/dashboard-stores.js',
    })
  )
})

pages.get('/dashboard/listings', async (c) => {
  const user = c.get('user')
  if (!user) return c.redirect('/login?redirect=/dashboard/listings')

  const inner = `
    <div class="flex flex-wrap items-start justify-between gap-3 mb-5">
      <div>
        <h1 class="font-display font-700 text-xl text-navy-900">Multi-Channel Listings</h1>
        <p class="text-sm text-gray-500 mt-1">Manage products pushed to Shopify, eBay, CJdropshipping &amp; WooCommerce, or imported into Axe's Era Trade HUB.</p>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <a href="/dashboard/stores" class="border border-gray-200 bg-white hover:bg-gray-50 text-navy-700 font-medium px-3.5 py-2 rounded-lg text-sm transition">
          <i class="fas fa-cloud-arrow-down mr-1.5 text-brand-500"></i>Import from Store
        </a>
        <button id="sync-all-pending-btn" class="border border-gray-200 bg-white hover:bg-gray-50 text-navy-700 font-medium px-3.5 py-2 rounded-lg text-sm transition">
          <i class="fas fa-rotate mr-1.5"></i>Sync All Pending
        </button>
        <button id="open-compose-listing-btn" class="bg-brand-500 hover:bg-brand-600 text-white font-medium px-4 py-2 rounded-lg text-sm transition">
          <i class="fas fa-paper-plane mr-1.5"></i>Push Product to Store
        </button>
      </div>
    </div>

    <div id="listings-kpis" class="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4"></div>

    <div class="flex flex-wrap items-center gap-2 mb-4">
      <select id="filter-platform" class="bg-white border border-gray-200 rounded-lg px-3 py-2 text-xs text-navy-700">
        <option value="">All Platforms</option>
        <option value="shopify">Shopify</option>
        <option value="ebay">eBay</option>
        <option value="cjdropshipping">CJdropshipping</option>
        <option value="woocommerce">WooCommerce</option>
      </select>
      <select id="filter-status" class="bg-white border border-gray-200 rounded-lg px-3 py-2 text-xs text-navy-700">
        <option value="">All Statuses</option>
        <option value="synced">Synced</option>
        <option value="pending">Pending</option>
        <option value="error">Error</option>
      </select>
      <input id="filter-search" type="text" placeholder="Filter by title or store..." class="bg-white border border-gray-200 rounded-lg px-3 py-2 text-xs flex-1 min-w-[180px]" />
    </div>

    <div id="listings-table" class="bg-white rounded-xl border border-gray-100 overflow-hidden min-h-[200px]"></div>

    <!-- Multi-Channel Push Composer Modal -->
    <div id="compose-modal" class="hidden fixed inset-0 bg-black/50 z-[90] flex items-center justify-center p-4">
      <div class="bg-white rounded-2xl w-full max-w-2xl max-h-[92vh] overflow-y-auto shadow-2xl">
        <div class="flex items-center justify-between px-6 py-4 border-b border-gray-100 sticky top-0 bg-white z-10">
          <h3 class="font-display font-700 text-navy-900">Push Optimized Listing to Store</h3>
          <button id="close-compose-btn" type="button" class="text-gray-400 hover:text-gray-600"><i class="fas fa-times text-lg"></i></button>
        </div>
        <form id="compose-form" class="p-6 space-y-4">
          <div>
            <label class="text-sm font-medium text-navy-700 block mb-1.5">Choose Product from Axe's Era Trade HUB *</label>
            <select id="cmp-product" required class="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm"></select>
          </div>
          <div>
            <div class="flex items-center justify-between mb-1.5">
              <label class="text-sm font-medium text-navy-700">Channel Listing Title</label>
              <button type="button" id="cmp-optimize-btn" class="text-xs font-semibold text-brand-600 hover:underline">
                <i class="fas fa-wand-magic-sparkles mr-1"></i>Optimize for eBay (80 chars)
              </button>
            </div>
            <input id="cmp-title" type="text" maxlength="200" class="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm" />
            <p id="cmp-title-count" class="text-[11px] text-gray-400 mt-1">0 chars</p>
          </div>
          <div>
            <label class="text-sm font-medium text-navy-700 block mb-1.5">Channel Description</label>
            <textarea id="cmp-desc" rows="3" class="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm"></textarea>
          </div>
          <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 p-3 rounded-xl border border-slate-200">
            <div>
              <label class="text-[11px] text-gray-500 block mb-1">Base Cost ($)</label>
              <input id="cmp-cost" type="number" step="0.01" readonly class="w-full bg-gray-100 border border-gray-200 rounded px-2 py-1.5 text-xs" />
            </div>
            <div>
              <label class="text-[11px] text-gray-500 block mb-1">Markup (%)</label>
              <input id="cmp-markup" type="number" step="1" value="40" class="w-full bg-white border border-gray-200 rounded px-2 py-1.5 text-xs" />
            </div>
            <div>
              <label class="text-[11px] font-semibold text-navy-700 block mb-1">Listed Price ($) *</label>
              <input id="cmp-price" type="number" step="0.01" min="0" required class="w-full bg-white border border-gray-200 rounded px-2 py-1.5 text-xs font-semibold" />
            </div>
            <div>
              <label class="text-[11px] text-gray-500 block mb-1">Stock Qty</label>
              <input id="cmp-qty" type="number" min="1" value="50" class="w-full bg-white border border-gray-200 rounded px-2 py-1.5 text-xs" />
            </div>
            <p id="cmp-profit-note" class="col-span-full text-[11px] text-gray-600"></p>
          </div>
          <div>
            <label class="text-sm font-medium text-navy-700 block mb-1.5">Target Connected Stores *</label>
            <div id="cmp-stores" class="space-y-2"></div>
          </div>
          <div class="flex gap-3 pt-2">
            <button type="submit" id="cmp-push-btn" class="flex-1 bg-brand-500 hover:bg-brand-600 text-white font-semibold py-2.5 rounded-lg text-sm transition">
              Push Live Now
            </button>
            <button type="button" id="cmp-queue-btn" class="px-4 py-2.5 border border-gray-200 rounded-lg text-navy-700 hover:bg-gray-50 text-sm">
              Save as Pending
            </button>
          </div>
        </form>
      </div>
    </div>`

  return c.html(
    layout(dashShell(user, 'listings', inner), {
      title: 'Multi-Channel Listings',
      pageScript: '/static/js/dashboard-listings.js',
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
