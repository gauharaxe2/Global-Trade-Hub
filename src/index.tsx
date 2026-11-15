import { Hono } from 'hono'
import { serveStatic } from 'hono/cloudflare-workers'
import { attachUser } from './lib/middleware'
import type { AppUser } from './lib/middleware'
import { ensureDbInitialized } from './lib/db-init'

import apiAuth from './routes/api-auth'
import apiProducts from './routes/api-products'
import apiCategories from './routes/api-categories'
import apiSuppliers from './routes/api-suppliers'
import apiCart from './routes/api-cart'
import apiOrders from './routes/api-orders'
import apiRfq from './routes/api-rfq'
import apiWishlist from './routes/api-wishlist'
import apiDashboard from './routes/api-dashboard'
import apiPayments from './routes/api-payments'
import apiMessages from './routes/api-messages'
import apiStores from './routes/api-stores'
import apiListings from './routes/api-listings'
import apiSourcing from './routes/api-sourcing'

import pagesHome from './routes/pages-home'
import pagesProducts from './routes/pages-products'
import pagesProductDetail from './routes/pages-product-detail'
import pagesSuppliers from './routes/pages-suppliers'
import pagesRfq from './routes/pages-rfq'
import pagesCart from './routes/pages-cart'
import pagesAuth from './routes/pages-auth'
import pagesDashboard from './routes/pages-dashboard'
import pagesMessages from './routes/pages-messages'
import pagesSourcing from './routes/pages-sourcing'

type Bindings = { DB: D1Database; STRIPE_SECRET_KEY?: string }
type Variables = { user?: AppUser }

const app = new Hono<{ Bindings: Bindings; Variables: Variables }>()

app.use('/static/*', async (c, next) => {
  if ((c.env as Record<string, unknown> | undefined)?.__STATIC_CONTENT) {
    return serveStatic({ root: './public' })(c, next)
  }
  await next()
})
app.use('*', async (c, next) => {
  if (!c.req.path.startsWith('/static/') && c.env?.DB) {
    await ensureDbInitialized(c.env.DB)
  }
  await next()
})
app.use('*', attachUser)

// ---- API routes ----
app.route('/api/auth', apiAuth)
app.route('/api/products', apiProducts)
app.route('/api/categories', apiCategories)
app.route('/api/suppliers', apiSuppliers)
app.route('/api/cart', apiCart)
app.route('/api/orders', apiOrders)
app.route('/api/rfq', apiRfq)
app.route('/api/wishlist', apiWishlist)
app.route('/api/dashboard', apiDashboard)
app.route('/api/payments', apiPayments)
app.route('/api/messages', apiMessages)
app.route('/api/stores', apiStores)
app.route('/api/listings', apiListings)
app.route('/api/sourcing', apiSourcing)

// ---- Page routes ----
app.route('/', pagesHome)
app.route('/', pagesProducts)
app.route('/', pagesProductDetail)
app.route('/', pagesSuppliers)
app.route('/', pagesRfq)
app.route('/', pagesCart)
app.route('/', pagesAuth)
app.route('/', pagesDashboard)
app.route('/', pagesMessages)
app.route('/', pagesSourcing)

app.notFound((c) => {
  return c.html(
    `<!DOCTYPE html><html><head><title>404 Not Found</title><script src="https://cdn.tailwindcss.com"></script></head>
    <body class="bg-gray-50 flex items-center justify-center min-h-screen">
      <div class="text-center">
        <h1 class="text-6xl font-bold text-gray-300 mb-4">404</h1>
        <p class="text-gray-500 mb-6">Page not found</p>
        <a href="/" class="text-orange-500 hover:underline">Go back home</a>
      </div>
    </body></html>`,
    404
  )
})

export default app
