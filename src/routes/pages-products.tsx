import { Hono } from 'hono'
import { layout } from '../lib/layout'
import type { AppBindings, AppVariables } from '../lib/middleware'
import { listCategories, listSuppliers } from '../lib/firestore-data'

const pages = new Hono<{ Bindings: AppBindings; Variables: AppVariables }>()

pages.get('/products', async (c) => {
  const [allCategories, allSuppliers] = await Promise.all([listCategories(), listSuppliers()])
  const categories = {
    results: allCategories.filter((cat) => cat.parent_id === null),
  }
  const countries = {
    results: Array.from(new Set(allSuppliers.map((s) => s.country).filter(Boolean)))
      .sort((a, b) => a.localeCompare(b))
      .map((country) => ({ country })),
  }

  const content = `
  <div class="max-w-7xl mx-auto px-4 py-6">
    <nav class="text-xs text-gray-400 mb-4"><a href="/" class="hover:text-brand-500">Home</a> <i class="fas fa-chevron-right mx-1 text-[8px]"></i> <span class="text-navy-700">Products</span></nav>

    <div class="grid lg:grid-cols-[260px_1fr] gap-6">
      <!-- FILTERS SIDEBAR -->
      <aside class="hidden lg:block">
        <div class="bg-white rounded-xl border border-gray-100 p-5 sticky top-20">
          <h3 class="font-semibold text-navy-900 mb-4 flex items-center justify-between">
            Filters
            <button id="clear-filters" class="text-xs text-brand-500 font-normal hover:underline">Clear all</button>
          </h3>

          <div class="mb-5">
            <h4 class="text-sm font-medium text-navy-700 mb-2">Category</h4>
            <select id="filter-category" class="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm">
              <option value="">All Categories</option>
              ${(categories.results as any[]).map((cat) => `<option value="${cat.slug}">${cat.name}</option>`).join('')}
            </select>
          </div>

          <div class="mb-5">
            <h4 class="text-sm font-medium text-navy-700 mb-2">Supplier Country</h4>
            <select id="filter-country" class="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm">
              <option value="">All Countries</option>
              ${(countries.results as any[]).map((row) => `<option value="${row.country}">${row.country}</option>`).join('')}
            </select>
          </div>

          <div class="mb-5">
            <h4 class="text-sm font-medium text-navy-700 mb-2">Price Range (USD)</h4>
            <div class="flex items-center gap-2">
              <input id="filter-min-price" type="number" placeholder="Min" class="w-1/2 border border-gray-200 rounded-lg px-2 py-2 text-sm" />
              <span class="text-gray-400">-</span>
              <input id="filter-max-price" type="number" placeholder="Max" class="w-1/2 border border-gray-200 rounded-lg px-2 py-2 text-sm" />
            </div>
          </div>

          <div class="mb-5">
            <label class="flex items-center gap-2 text-sm text-navy-700 cursor-pointer">
              <input type="checkbox" id="filter-dropship" class="rounded text-brand-500 focus:ring-brand-400" />
              Dropship Available
            </label>
          </div>

          <button id="apply-filters" class="w-full bg-navy-800 hover:bg-navy-900 text-white font-medium py-2.5 rounded-lg text-sm transition">Apply Filters</button>
        </div>
      </aside>

      <!-- RESULTS -->
      <div>
        <div class="flex items-center justify-between mb-4 flex-wrap gap-3">
          <div>
            <h1 class="font-display font-700 text-xl text-navy-900" id="results-title">Products</h1>
            <p class="text-sm text-gray-500" id="results-count"></p>
          </div>
          <div class="flex items-center gap-2">
            <label class="text-sm text-gray-500 hidden sm:inline">Sort by:</label>
            <select id="sort-select" class="border border-gray-200 rounded-lg px-3 py-2 text-sm">
              <option value="relevance">Best Match</option>
              <option value="newest">Newest</option>
              <option value="price_asc">Price: Low to High</option>
              <option value="price_desc">Price: High to Low</option>
              <option value="rating">Highest Rated</option>
              <option value="popular">Most Popular</option>
            </select>
          </div>
        </div>

        <div id="products-grid" class="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-5 min-h-[400px]">
          ${skeletonCards(8)}
        </div>

        <div id="pagination" class="flex items-center justify-center gap-2 mt-8"></div>
      </div>
    </div>
  </div>`

  return c.html(layout(content, { title: 'Browse Products', activeNav: 'products', pageScript: '/static/js/products.js' }))
})

function skeletonCards(n: number): string {
  return Array(n)
    .fill(0)
    .map(
      () => `
    <div class="bg-white rounded-xl border border-gray-100 overflow-hidden">
      <div class="skeleton w-full h-44"></div>
      <div class="p-3.5 space-y-2">
        <div class="skeleton h-4 w-full rounded"></div>
        <div class="skeleton h-4 w-2/3 rounded"></div>
        <div class="skeleton h-3 w-1/2 rounded"></div>
      </div>
    </div>`
    )
    .join('')
}

export default pages
