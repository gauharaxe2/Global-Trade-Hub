// Shared HTML layout shell for all pages (server-rendered strings)
export const SITE_LOGO_URL = '/assets/aistudio/012868a5-b401-4338-9c4b-b1d345f4eefb_removalai_preview_df69253f.png'

export interface LayoutOptions {
  title?: string
  description?: string
  activeNav?: string
  bodyClass?: string
  extraHead?: string
  pageScript?: string // e.g. '/static/js/home.js'
}

export function layout(content: string, opts: LayoutOptions = {}): string {
  const title = opts.title ? `${opts.title} | Axe's Era Trade HUB` : "Axe's Era Trade HUB — Global B2B Marketplace"
  const description =
    opts.description ||
    "Axe's Era Trade HUB connects manufacturers, wholesalers and dropshippers worldwide. Source products in bulk, request quotes, and grow your business globally."

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${title}</title>
  <meta name="description" content="${description}">
  <meta property="og:title" content="${title}">
  <meta property="og:description" content="${description}">
  <meta property="og:image" content="${SITE_LOGO_URL}">
  <link rel="icon" type="image/png" href="${SITE_LOGO_URL}">
  <link rel="apple-touch-icon" href="${SITE_LOGO_URL}">

  <script src="https://cdn.tailwindcss.com"></script>
  <link href="https://cdn.jsdelivr.net/npm/@fortawesome/fontawesome-free@6.4.0/css/all.min.css" rel="stylesheet">
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=Poppins:wght@600;700;800&display=swap" rel="stylesheet">
  <script src="https://cdn.jsdelivr.net/npm/axios@1.6.0/dist/axios.min.js"></script>
  <script src="https://cdn.jsdelivr.net/npm/dayjs@1.11.10/dayjs.min.js"></script>
  <script src="https://cdn.jsdelivr.net/npm/chart.js"></script>
  <link href="/static/css/app.css" rel="stylesheet">
  <script>
    tailwind.config = {
      theme: {
        extend: {
          fontFamily: { sans: ['Inter','sans-serif'], display: ['Poppins','sans-serif'] },
          colors: {
            navy: { 50:'#eef2f9',100:'#d4e0f0',200:'#a9c1e1',300:'#7ea3d2',400:'#5384c3',500:'#2f5faa',600:'#1e4787',700:'#153564',800:'#0f2647',900:'#0a1a30' },
            brand: { 50:'#fff4ed',100:'#ffe4d3',200:'#ffc9a6',300:'#ffa66e',400:'#ff7f38',500:'#f9640f',600:'#ea4a05',700:'#c23606',800:'#9a2c0d',900:'#7c270f' }
          },
          boxShadow: { card: '0 2px 10px rgba(15,38,71,0.06)', cardHover: '0 8px 24px rgba(15,38,71,0.12)' }
        }
      }
    }
  </script>
  ${opts.extraHead || ''}
</head>
<body class="bg-gray-50 font-sans text-navy-900 ${opts.bodyClass || ''}">
  ${topBar()}
  ${navbar(opts.activeNav)}
  <div id="app-root">${content}</div>
  ${footer()}
  <div id="toast-container" class="fixed top-20 right-4 z-[100] flex flex-col gap-2"></div>
  <script type="module" src="/static/js/firebase-app.js"></script>
  <script src="/static/js/common.js"></script>
  ${opts.pageScript ? `<script src="${opts.pageScript}"></script>` : ''}
</body>
</html>`
}

function topBar(): string {
  return `
  <div class="bg-navy-900 text-navy-100 text-xs">
    <div class="max-w-7xl mx-auto px-4 flex items-center justify-between h-9">
      <div class="flex items-center gap-4">
        <span><i class="fas fa-globe mr-1"></i> Trusted by 40,000+ businesses in 190+ countries</span>
      </div>
      <div class="hidden md:flex items-center gap-4">
        <a href="/sell" class="hover:text-white transition"><i class="fas fa-store mr-1"></i>Become a Supplier</a>
        <span class="w-px h-3 bg-navy-700"></span>
        <a href="/help" class="hover:text-white transition">Help Center</a>
        <span class="w-px h-3 bg-navy-700"></span>
        <span id="lang-currency"><i class="fas fa-dollar-sign mr-1"></i>USD <span class="mx-1">|</span> <i class="fas fa-language mr-1"></i>English</span>
      </div>
    </div>
  </div>`
}

function navbar(active?: string): string {
  const navItem = (href: string, label: string, key: string) =>
    `<a href="${href}" class="nav-link px-3 py-2 rounded-lg text-sm font-medium transition ${active === key ? 'text-brand-500 bg-brand-50' : 'text-navy-700 hover:text-brand-500 hover:bg-brand-50'}">${label}</a>`

  return `
  <header class="bg-white sticky top-0 z-50 shadow-sm border-b border-gray-100">
    <div class="max-w-7xl mx-auto px-4">
      <div class="flex items-center gap-4 h-[76px]">
        <a href="/" class="flex items-center gap-2.5 shrink-0">
          <div class="w-16 h-16 overflow-hidden shrink-0 flex items-center justify-center">
            <img src="${SITE_LOGO_URL}" alt="Axe's Era Trade HUB" class="w-full h-full object-contain scale-[1.45]" />
          </div>
          <span class="font-display font-800 text-lg xl:text-xl text-navy-900 tracking-tight whitespace-nowrap">Axe's Era Trade <span class="text-brand-500">HUB</span></span>
        </a>

        <div class="hidden lg:flex items-center relative">
          <button id="cat-menu-btn" class="flex items-center gap-2 px-3 py-2 text-sm font-medium text-navy-700 hover:text-brand-500 border border-gray-200 rounded-lg">
            <i class="fas fa-bars"></i> Categories
          </button>
          <div id="cat-menu" class="hidden absolute top-12 left-0 w-72 bg-white shadow-cardHover rounded-xl border border-gray-100 py-2 max-h-[70vh] overflow-y-auto"></div>
        </div>

        <div class="flex-1 max-w-2xl">
          <form id="global-search-form" class="relative">
            <input id="global-search-input" type="text" placeholder="Search products, suppliers, e.g. 'wireless earbuds'"
              class="w-full h-11 pl-4 pr-24 rounded-lg border border-gray-200 focus:border-brand-400 focus:ring-2 focus:ring-brand-100 outline-none text-sm" />
            <button type="submit" class="absolute right-1 top-1 h-9 px-4 bg-brand-500 hover:bg-brand-600 text-white rounded-md text-sm font-medium transition">
              <i class="fas fa-search"></i>
            </button>
          </form>
        </div>

        <nav class="hidden lg:flex items-center gap-1">
          ${navItem('/products', 'Products', 'products')}
          ${navItem('/suppliers', 'Suppliers', 'suppliers')}
          ${navItem('/rfq', 'Request Quote', 'rfq')}
        </nav>

        <div class="flex items-center gap-2">
          <a href="/wishlist" class="hidden sm:flex w-10 h-10 items-center justify-center rounded-lg hover:bg-gray-100 text-navy-700 relative" title="Wishlist">
            <i class="far fa-heart text-lg"></i>
          </a>
          <a href="/messages" class="hidden sm:flex w-10 h-10 items-center justify-center rounded-lg hover:bg-gray-100 text-navy-700 relative" title="Messages">
            <i class="far fa-comment-dots text-lg"></i>
            <span id="msg-badge" class="hidden absolute -top-1 -right-1 bg-brand-500 text-white text-[10px] font-bold rounded-full w-4.5 h-4.5 min-w-[18px] h-[18px] flex items-center justify-center">0</span>
          </a>
          <a href="/cart" class="w-10 h-10 flex items-center justify-center rounded-lg hover:bg-gray-100 text-navy-700 relative" title="Cart">
            <i class="fas fa-shopping-cart text-lg"></i>
            <span id="cart-badge" class="hidden absolute -top-1 -right-1 bg-brand-500 text-white text-[10px] font-bold rounded-full w-4.5 h-4.5 min-w-[18px] h-[18px] flex items-center justify-center">0</span>
          </a>
          <div id="auth-area" class="flex items-center gap-2">
            <a href="/login" class="px-3 py-2 text-sm font-medium text-navy-700 hover:text-brand-500">Sign In</a>
            <a href="/register" class="px-4 py-2 text-sm font-semibold text-white bg-navy-800 hover:bg-navy-900 rounded-lg transition">Join Free</a>
          </div>
        </div>
      </div>
    </div>
  </header>`
}

function footer(): string {
  return `
  <footer class="bg-navy-900 text-navy-200 mt-16">
    <div class="max-w-7xl mx-auto px-4 py-12 grid grid-cols-2 md:grid-cols-5 gap-8">
      <div class="col-span-2">
        <div class="flex items-center gap-3 mb-4">
          <div class="w-20 h-20 overflow-hidden shrink-0 flex items-center justify-center">
            <img src="${SITE_LOGO_URL}" alt="Axe's Era Trade HUB" class="w-full h-full object-contain scale-[1.42]" />
          </div>
          <span class="font-display font-800 text-2xl text-white">Axe's Era Trade <span class="text-brand-400">HUB</span></span>
        </div>
        <p class="text-sm text-navy-300 max-w-xs mb-4">The world's B2B marketplace connecting manufacturers, wholesalers and dropshippers across 190+ countries.</p>
        <div class="flex gap-3">
          <a href="#" class="w-9 h-9 rounded-full bg-navy-800 hover:bg-brand-500 flex items-center justify-center transition"><i class="fab fa-linkedin-in"></i></a>
          <a href="#" class="w-9 h-9 rounded-full bg-navy-800 hover:bg-brand-500 flex items-center justify-center transition"><i class="fab fa-x-twitter"></i></a>
          <a href="#" class="w-9 h-9 rounded-full bg-navy-800 hover:bg-brand-500 flex items-center justify-center transition"><i class="fab fa-facebook-f"></i></a>
          <a href="#" class="w-9 h-9 rounded-full bg-navy-800 hover:bg-brand-500 flex items-center justify-center transition"><i class="fab fa-instagram"></i></a>
        </div>
      </div>
      <div>
        <h4 class="font-semibold text-white mb-3">For Buyers</h4>
        <ul class="space-y-2 text-sm text-navy-300">
          <li><a href="/products" class="hover:text-white">Browse Products</a></li>
          <li><a href="/rfq" class="hover:text-white">Post an RFQ</a></li>
          <li><a href="/suppliers" class="hover:text-white">Verified Suppliers</a></li>
          <li><a href="/register" class="hover:text-white">Dropshipping Program</a></li>
        </ul>
      </div>
      <div>
        <h4 class="font-semibold text-white mb-3">For Suppliers</h4>
        <ul class="space-y-2 text-sm text-navy-300">
          <li><a href="/sell" class="hover:text-white">Start Selling</a></li>
          <li><a href="/register?role=manufacturer" class="hover:text-white">Manufacturer Signup</a></li>
          <li><a href="/register?role=wholesaler" class="hover:text-white">Wholesaler Signup</a></li>
          <li><a href="/dashboard" class="hover:text-white">Seller Dashboard</a></li>
        </ul>
      </div>
      <div>
        <h4 class="font-semibold text-white mb-3">Company</h4>
        <ul class="space-y-2 text-sm text-navy-300">
          <li><a href="/help" class="hover:text-white">Help Center</a></li>
          <li><a href="#" class="hover:text-white">Trade Assurance</a></li>
          <li><a href="#" class="hover:text-white">Terms of Service</a></li>
          <li><a href="#" class="hover:text-white">Privacy Policy</a></li>
        </ul>
      </div>
    </div>
    <div class="border-t border-navy-800">
      <div class="max-w-7xl mx-auto px-4 py-4 flex flex-col md:flex-row justify-between items-center gap-3 text-xs text-navy-400">
        <span>© 2026 Axe's Era Trade HUB. All rights reserved.</span>
        <div class="flex items-center gap-2">
          <span class="text-navy-400">Powered by:</span>
          <a href="https://www.gauharaxe.org" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-navy-800 hover:bg-brand-500 text-white font-semibold border border-navy-700 hover:border-brand-500 transition">
            Axe's Era Enterprises
            <i class="fas fa-arrow-up-right-from-square text-[10px]"></i>
          </a>
        </div>
        <div class="flex items-center gap-3">
          <i class="fab fa-cc-visa text-lg"></i>
          <i class="fab fa-cc-mastercard text-lg"></i>
          <i class="fab fa-cc-paypal text-lg"></i>
          <i class="fas fa-shield-alt"></i> Secure Global Payments
        </div>
      </div>
    </div>
  </footer>`
}
