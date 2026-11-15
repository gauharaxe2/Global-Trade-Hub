import { Hono } from 'hono'
import { layout } from '../lib/layout'

const pages = new Hono()

pages.get('/login', async (c) => {
  const redirect = c.req.query('redirect') || '/'
  const content = `
  <div class="max-w-md mx-auto px-4 py-16">
    <div class="bg-white rounded-2xl border border-gray-100 shadow-card p-8">
      <div class="text-center mb-6">
        <div class="w-14 h-14 rounded-xl bg-gradient-to-br from-brand-500 to-brand-600 flex items-center justify-center mx-auto mb-3">
          <i class="fas fa-globe-americas text-white text-2xl"></i>
        </div>
        <h1 class="font-display font-700 text-2xl text-navy-900">Welcome Back</h1>
        <p class="text-sm text-gray-500 mt-1">Sign in to your GlobalTrade Hub account</p>
      </div>
      <form id="login-form" class="space-y-4">
        <input type="hidden" name="redirect" value="${redirect}" />
        <div>
          <label class="text-sm font-medium text-navy-700 block mb-1.5">Email Address</label>
          <input name="email" type="email" required placeholder="you@company.com" class="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm" />
        </div>
        <div>
          <label class="text-sm font-medium text-navy-700 block mb-1.5">Password</label>
          <input name="password" type="password" required placeholder="••••••••" class="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm" />
        </div>
        <div id="login-error" class="hidden text-sm text-red-600 bg-red-50 rounded-lg px-3 py-2"></div>
        <button type="submit" class="w-full bg-brand-500 hover:bg-brand-600 text-white font-semibold py-3 rounded-lg transition">Sign In</button>
      </form>
      <div class="my-4 flex items-center gap-3 text-xs text-gray-400">
        <div class="flex-1 h-px bg-gray-200"></div><span>OR</span><div class="flex-1 h-px bg-gray-200"></div>
      </div>
      <button type="button" id="google-login-btn" data-redirect="${redirect}" class="w-full border border-gray-200 hover:bg-gray-50 text-navy-800 font-medium py-2.5 rounded-lg transition flex items-center justify-center gap-2 text-sm">
        <i class="fab fa-google text-brand-500"></i> Continue with Google
      </button>
      <div class="mt-4 p-3 bg-navy-50 rounded-lg text-xs text-navy-600">
        <strong>Demo accounts</strong> (password: <code>demo1234</code>):<br/>
        buyer@demo.com · manufacturer@demo.com · wholesaler@demo.com · dropshipper@demo.com
      </div>
      <p class="text-center text-sm text-gray-500 mt-6">Don't have an account? <a href="/register" class="text-brand-500 font-medium hover:underline">Join Free</a></p>
    </div>
  </div>`
  return c.html(layout(content, { title: 'Sign In', pageScript: '/static/js/login.js' }))
})

pages.get('/register', async (c) => {
  const role = c.req.query('role') || 'buyer'
  const content = `
  <div class="max-w-xl mx-auto px-4 py-16">
    <div class="bg-white rounded-2xl border border-gray-100 shadow-card p-8">
      <div class="text-center mb-6">
        <div class="w-14 h-14 rounded-xl bg-gradient-to-br from-brand-500 to-brand-600 flex items-center justify-center mx-auto mb-3">
          <i class="fas fa-globe-americas text-white text-2xl"></i>
        </div>
        <h1 class="font-display font-700 text-2xl text-navy-900">Create Your Account</h1>
        <p class="text-sm text-gray-500 mt-1">Join 40,000+ businesses trading globally</p>
      </div>

      <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-6">
        ${roleCard('buyer', 'Buyer', 'fa-cart-shopping', role)}
        ${roleCard('dropshipper', 'Dropshipper', 'fa-truck-fast', role)}
        ${roleCard('manufacturer', 'Manufacturer', 'fa-industry', role)}
        ${roleCard('wholesaler', 'Wholesaler', 'fa-warehouse', role)}
      </div>

      <form id="register-form" class="space-y-4">
        <input type="hidden" name="role" id="role-input" value="${role}" />
        <div class="grid sm:grid-cols-2 gap-4">
          <div>
            <label class="text-sm font-medium text-navy-700 block mb-1.5">Full Name *</label>
            <input name="full_name" type="text" required placeholder="John Doe" class="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm" />
          </div>
          <div>
            <label class="text-sm font-medium text-navy-700 block mb-1.5">Company Name</label>
            <input name="company_name" type="text" placeholder="Your Company Ltd." class="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm" />
          </div>
        </div>
        <div>
          <label class="text-sm font-medium text-navy-700 block mb-1.5">Email Address *</label>
          <input name="email" type="email" required placeholder="you@company.com" class="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm" />
        </div>
        <div class="grid sm:grid-cols-2 gap-4">
          <div>
            <label class="text-sm font-medium text-navy-700 block mb-1.5">Country</label>
            <input name="country" type="text" placeholder="United States" class="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm" />
          </div>
          <div>
            <label class="text-sm font-medium text-navy-700 block mb-1.5">Phone</label>
            <input name="phone" type="text" placeholder="+1 555 000 0000" class="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm" />
          </div>
        </div>
        <div>
          <label class="text-sm font-medium text-navy-700 block mb-1.5">Password *</label>
          <input name="password" type="password" required minlength="6" placeholder="At least 6 characters" class="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm" />
        </div>
        <div id="register-error" class="hidden text-sm text-red-600 bg-red-50 rounded-lg px-3 py-2"></div>
        <label class="flex items-start gap-2 text-xs text-gray-500">
          <input type="checkbox" required class="mt-0.5 rounded text-brand-500" />
          I agree to the Terms of Service and Privacy Policy
        </label>
        <button type="submit" class="w-full bg-brand-500 hover:bg-brand-600 text-white font-semibold py-3 rounded-lg transition">Create Account</button>
      </form>
      <div class="my-4 flex items-center gap-3 text-xs text-gray-400">
        <div class="flex-1 h-px bg-gray-200"></div><span>OR</span><div class="flex-1 h-px bg-gray-200"></div>
      </div>
      <button type="button" id="google-register-btn" class="w-full border border-gray-200 hover:bg-gray-50 text-navy-800 font-medium py-2.5 rounded-lg transition flex items-center justify-center gap-2 text-sm">
        <i class="fab fa-google text-brand-500"></i> Continue with Google
      </button>
      <p class="text-center text-sm text-gray-500 mt-6">Already have an account? <a href="/login" class="text-brand-500 font-medium hover:underline">Sign In</a></p>
    </div>
  </div>`
  return c.html(layout(content, { title: 'Join GlobalTrade Hub', pageScript: '/static/js/register.js' }))
})

pages.get('/sell', async (c) => {
  const content = `
  <div class="max-w-5xl mx-auto px-4 py-16 text-center">
    <span class="inline-flex items-center gap-2 bg-brand-50 text-brand-600 text-xs font-semibold px-3 py-1.5 rounded-full mb-5">
      <i class="fas fa-bolt"></i> Free to List
    </span>
    <h1 class="font-display font-700 text-3xl md:text-4xl text-navy-900 mb-4">Grow Your Business Globally</h1>
    <p class="text-gray-500 max-w-2xl mx-auto mb-10">Join thousands of manufacturers and wholesalers reaching millions of buyers and dropshippers across 190+ countries.</p>
    <div class="grid md:grid-cols-3 gap-6 mb-12 text-left">
      <div class="bg-white border border-gray-100 rounded-xl p-6">
        <i class="fas fa-earth-americas text-3xl text-brand-500 mb-3"></i>
        <h3 class="font-semibold text-navy-900 mb-2">Global Reach</h3>
        <p class="text-sm text-gray-500">Access buyers, wholesalers and dropshippers from every corner of the world.</p>
      </div>
      <div class="bg-white border border-gray-100 rounded-xl p-6">
        <i class="fas fa-chart-line text-3xl text-brand-500 mb-3"></i>
        <h3 class="font-semibold text-navy-900 mb-2">Powerful Dashboard</h3>
        <p class="text-sm text-gray-500">Manage products, orders, and RFQs with real-time analytics.</p>
      </div>
      <div class="bg-white border border-gray-100 rounded-xl p-6">
        <i class="fas fa-shield-halved text-3xl text-brand-500 mb-3"></i>
        <h3 class="font-semibold text-navy-900 mb-2">Secure Payments</h3>
        <p class="text-sm text-gray-500">Get paid safely with Trade Assurance protection on every order.</p>
      </div>
    </div>
    <div class="flex justify-center gap-4">
      <a href="/register?role=manufacturer" class="bg-brand-500 hover:bg-brand-600 text-white font-semibold px-8 py-3.5 rounded-lg transition">Register as Manufacturer</a>
      <a href="/register?role=wholesaler" class="border border-navy-800 text-navy-800 hover:bg-navy-50 font-semibold px-8 py-3.5 rounded-lg transition">Register as Wholesaler</a>
    </div>
  </div>`
  return c.html(layout(content, { title: 'Sell on GlobalTrade Hub' }))
})

pages.get('/help', async (c) => {
  const content = `
  <div class="max-w-3xl mx-auto px-4 py-16">
    <h1 class="font-display font-700 text-3xl text-navy-900 mb-8 text-center">Help Center</h1>
    <div class="space-y-4">
      ${faqItem('How does bulk pricing work?', 'Most products offer tiered pricing — the more you order, the lower the per-unit price. Check the pricing table on each product page.')}
      ${faqItem('What is an RFQ?', 'A Request for Quotation (RFQ) lets you describe what you need and receive competitive quotes from multiple verified suppliers.')}
      ${faqItem('Can I dropship products?', 'Yes! Look for the "Dropship Available" badge on product listings. Suppliers offering this will ship directly to your customers.')}
      ${faqItem('How are suppliers verified?', 'We verify business licenses, certifications, and conduct ongoing performance monitoring including response rate and order fulfillment.')}
      ${faqItem('What payment methods are supported?', 'We support bank transfers, credit cards, and trade assurance escrow payments for eligible orders.')}
    </div>
  </div>`
  return c.html(layout(content, { title: 'Help Center' }))
})

function roleCard(value: string, label: string, icon: string, current: string): string {
  const active = value === current
  return `
  <button type="button" data-role="${value}" class="role-card border-2 rounded-xl p-3 text-center transition ${active ? 'border-brand-500 bg-brand-50' : 'border-gray-200 hover:border-brand-200'}">
    <i class="fas ${icon} text-lg ${active ? 'text-brand-500' : 'text-gray-400'} mb-1"></i>
    <p class="text-xs font-medium ${active ? 'text-brand-600' : 'text-navy-600'}">${label}</p>
  </button>`
}

function faqItem(q: string, a: string): string {
  return `
  <details class="bg-white border border-gray-100 rounded-xl p-5 group">
    <summary class="font-medium text-navy-800 cursor-pointer list-none flex justify-between items-center">
      ${q}
      <i class="fas fa-chevron-down text-xs text-gray-400 group-open:rotate-180 transition"></i>
    </summary>
    <p class="text-sm text-gray-500 mt-3">${a}</p>
  </details>`
}

export default pages
