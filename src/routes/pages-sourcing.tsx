import { Hono } from 'hono'
import { layout } from '../lib/layout'
import type { AppBindings, AppVariables } from '../lib/middleware'

const pages = new Hono<{ Bindings: AppBindings; Variables: AppVariables }>()

// /sourcing - product sourcing hub for dropshippers/buyers:
// 1) browse/search catalog with an "Add to Sourcing List" action
// 2) manage the personal sourcing list (saved products) + import to a connected store
pages.get('/sourcing', async (c) => {
  const user = c.get('user')
  if (!user) return c.redirect('/login?redirect=/sourcing')

  const content = `
  <div class="max-w-7xl mx-auto px-4 py-6">
    <nav class="text-xs text-gray-400 mb-4"><a href="/" class="hover:text-brand-500">Home</a> <i class="fas fa-chevron-right mx-1 text-[8px]"></i> <span class="text-navy-700">Product Sourcing</span></nav>

    <div class="flex items-center justify-between mb-2 flex-wrap gap-3">
      <div>
        <h1 class="font-display font-700 text-2xl text-navy-900"><i class="fas fa-magnifying-glass-dollar mr-2 text-brand-500"></i>Product Sourcing</h1>
        <p class="text-sm text-gray-500 mt-1">Discover products to resell, save them to your sourcing list, and import them into your connected stores.</p>
      </div>
      <a href="/dashboard/stores" class="text-sm text-brand-600 hover:underline shrink-0"><i class="fas fa-plug mr-1"></i>Manage connected stores</a>
    </div>

    <!-- Tabs -->
    <div class="flex border-b border-gray-200 mt-5 mb-6 gap-6 text-sm font-medium">
      <button id="tab-browse-btn" class="sourcing-tab-btn sourcing-tab-active pb-3">Browse Products</button>
      <button id="tab-list-btn" class="sourcing-tab-btn text-gray-500 pb-3">My Sourcing List <span id="sourcing-count-badge" class="hidden ml-1 bg-brand-100 text-brand-600 text-xs px-1.5 py-0.5 rounded-full"></span></button>
    </div>

    <!-- BROWSE PANEL -->
    <div id="sourcing-browse-panel">
      <div class="flex items-center gap-3 mb-4 flex-wrap">
        <div class="relative flex-1 max-w-sm">
          <input id="sourcing-search-input" type="text" placeholder="Search products to source..." class="w-full h-10 pl-3 pr-3 rounded-lg border border-gray-200 focus:border-brand-400 outline-none text-sm" />
        </div>
        <label class="flex items-center gap-2 text-sm text-navy-700 cursor-pointer">
          <input type="checkbox" id="sourcing-dropship-filter" class="rounded text-brand-500" checked/>
          Dropship-ready only
        </label>
      </div>
      <div id="sourcing-browse-grid" class="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-5 min-h-[300px]"></div>
      <div id="sourcing-browse-pagination" class="flex items-center justify-center gap-2 mt-8"></div>
    </div>

    <!-- MY LIST PANEL -->
    <div id="sourcing-list-panel" class="hidden">
      <div id="sourcing-list-container" class="bg-white rounded-xl border border-gray-100 overflow-hidden min-h-[300px]"></div>
    </div>
  </div>

  <!-- Import to Store Modal -->
  <div id="sourcing-import-modal" class="hidden fixed inset-0 bg-black/40 z-[90] flex items-center justify-center p-4">
    <div class="bg-white rounded-2xl w-full max-w-sm">
      <div class="flex items-center justify-between px-6 py-4 border-b border-gray-100">
        <h3 class="font-semibold text-navy-900">Import to Store</h3>
        <button id="sourcing-import-close" class="text-gray-400 hover:text-gray-600"><i class="fas fa-times text-lg"></i></button>
      </div>
      <div class="p-6 space-y-4">
        <p class="text-sm text-gray-500">Choose which connected store to push this product to.</p>
        <select id="sourcing-import-store-select" class="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm"></select>
        <button id="sourcing-import-confirm" class="w-full bg-brand-500 hover:bg-brand-600 text-white font-semibold py-2.5 rounded-lg transition">
          <i class="fas fa-file-import mr-2"></i>Import Product
        </button>
        <p id="sourcing-no-stores-msg" class="hidden text-xs text-amber-600 bg-amber-50 rounded-lg px-3 py-2">You have no connected stores yet. <a href="/dashboard/stores" class="underline font-medium">Connect a store</a> first.</p>
      </div>
    </div>
  </div>

  <style>
    .sourcing-tab-btn { color:#64748b; }
    .sourcing-tab-active { color:#ea4a05 !important; border-bottom:2px solid #ea4a05; }
  </style>`

  return c.html(layout(content, { title: 'Product Sourcing', pageScript: '/static/js/sourcing.js' }))
})

export default pages
