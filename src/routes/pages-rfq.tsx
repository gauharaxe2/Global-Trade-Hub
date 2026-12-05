import { Hono } from 'hono'
import { layout } from '../lib/layout'
import type { AppBindings, AppVariables } from '../lib/middleware'
import { listCategories } from '../lib/firestore-data'

const pages = new Hono<{ Bindings: AppBindings; Variables: AppVariables }>()

pages.get('/rfq', async (c) => {
  const allCategories = await listCategories()
  const categories = {
    results: allCategories.filter((cat) => cat.parent_id === null),
  }

  const content = `
  <div class="max-w-7xl mx-auto px-4 py-6">
    <nav class="text-xs text-gray-400 mb-4"><a href="/" class="hover:text-brand-500">Home</a> <i class="fas fa-chevron-right mx-1 text-[8px]"></i> <span class="text-navy-700">Request for Quotation</span></nav>

    <div class="grid lg:grid-cols-[380px_1fr] gap-8">
      <!-- POST RFQ FORM -->
      <div>
        <div class="bg-white rounded-xl border border-gray-100 p-6 sticky top-20">
          <h1 class="font-display font-700 text-xl text-navy-900 mb-1">Post a Sourcing Request</h1>
          <p class="text-sm text-gray-500 mb-5">Get quotes from multiple verified suppliers in one request.</p>
          <form id="rfq-form" class="space-y-4">
            <div>
              <label class="text-sm font-medium text-navy-700 block mb-1.5">Product Title *</label>
              <input name="title" required type="text" placeholder="e.g. Custom Printed Cotton T-Shirts" class="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm" />
            </div>
            <div>
              <label class="text-sm font-medium text-navy-700 block mb-1.5">Category</label>
              <select name="category_id" class="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm">
                <option value="">Select category</option>
                ${(categories.results as any[]).map((cat) => `<option value="${cat.id}">${cat.name}</option>`).join('')}
              </select>
            </div>
            <div class="grid grid-cols-2 gap-3">
              <div>
                <label class="text-sm font-medium text-navy-700 block mb-1.5">Quantity *</label>
                <input name="quantity" required type="number" min="1" placeholder="1000" class="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm" />
              </div>
              <div>
                <label class="text-sm font-medium text-navy-700 block mb-1.5">Unit</label>
                <input name="unit" type="text" placeholder="pieces" value="pieces" class="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm" />
              </div>
            </div>
            <div class="grid grid-cols-2 gap-3">
              <div>
                <label class="text-sm font-medium text-navy-700 block mb-1.5">Target Price ($)</label>
                <input name="target_price" type="number" step="0.01" placeholder="2.50" class="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm" />
              </div>
              <div>
                <label class="text-sm font-medium text-navy-700 block mb-1.5">Max Budget ($)</label>
                <input name="budget_max" type="number" step="0.01" placeholder="5000" class="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm" />
              </div>
            </div>
            <div>
              <label class="text-sm font-medium text-navy-700 block mb-1.5">Destination Country</label>
              <input name="destination_country" type="text" placeholder="United States" class="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm" />
            </div>
            <div>
              <label class="text-sm font-medium text-navy-700 block mb-1.5">Deadline</label>
              <input name="deadline" type="date" class="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm" />
            </div>
            <div>
              <label class="text-sm font-medium text-navy-700 block mb-1.5">Detailed Requirements</label>
              <textarea name="description" rows="4" placeholder="Describe specifications, materials, packaging, certifications needed..." class="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm"></textarea>
            </div>
            <button type="submit" class="w-full bg-brand-500 hover:bg-brand-600 text-white font-semibold py-3 rounded-lg transition">
              <i class="fas fa-paper-plane mr-2"></i>Submit Request
            </button>
          </form>
        </div>
      </div>

      <!-- OPEN RFQs LIST -->
      <div>
        <div class="flex items-center justify-between mb-4">
          <h2 class="font-display font-700 text-xl text-navy-900">Open Sourcing Requests</h2>
          <a href="/rfq/my" class="text-sm text-brand-500 hover:underline">My RFQs <i class="fas fa-arrow-right ml-1"></i></a>
        </div>
        <div id="rfq-list" class="space-y-4 min-h-[400px]"></div>
      </div>
    </div>
  </div>`

  return c.html(layout(content, { title: 'Request for Quotation (RFQ)', activeNav: 'rfq', pageScript: '/static/js/rfq.js' }))
})

pages.get('/rfq/my', async (c) => {
  const content = `
  <div class="max-w-5xl mx-auto px-4 py-6">
    <nav class="text-xs text-gray-400 mb-4"><a href="/" class="hover:text-brand-500">Home</a> <i class="fas fa-chevron-right mx-1 text-[8px]"></i> <span class="text-navy-700">My RFQs</span></nav>
    <h1 class="font-display font-700 text-2xl text-navy-900 mb-6">My Sourcing Requests</h1>
    <div id="my-rfq-list" class="space-y-4 min-h-[300px]"></div>
  </div>`
  return c.html(layout(content, { title: 'My RFQs', activeNav: 'rfq', pageScript: '/static/js/rfq-my.js' }))
})

pages.get('/rfq/:id', async (c) => {
  const id = c.req.param('id')
  const content = `
  <div class="max-w-4xl mx-auto px-4 py-6">
    <nav class="text-xs text-gray-400 mb-4"><a href="/" class="hover:text-brand-500">Home</a> <i class="fas fa-chevron-right mx-1 text-[8px]"></i> <a href="/rfq" class="hover:text-brand-500">RFQ</a> <i class="fas fa-chevron-right mx-1 text-[8px]"></i> <span class="text-navy-700">Details</span></nav>
    <div id="rfq-detail" data-rfq-id="${id}" class="min-h-[300px]"></div>
  </div>`
  return c.html(layout(content, { title: 'RFQ Details', activeNav: 'rfq', pageScript: '/static/js/rfq-detail.js' }))
})

export default pages
