import { Hono } from 'hono'
import { layout } from '../lib/layout'
import type { AppBindings, AppVariables } from '../lib/middleware'

const pages = new Hono<{ Bindings: AppBindings; Variables: AppVariables }>()

pages.get('/cart', async (c) => {
  const content = `
  <div class="max-w-6xl mx-auto px-4 py-6">
    <nav class="text-xs text-gray-400 mb-4"><a href="/" class="hover:text-brand-500">Home</a> <i class="fas fa-chevron-right mx-1 text-[8px]"></i> <span class="text-navy-700">Shopping Cart</span></nav>
    <h1 class="font-display font-700 text-2xl text-navy-900 mb-6"><i class="fas fa-shopping-cart mr-2 text-brand-500"></i>Shopping Cart</h1>
    <div id="cart-container" class="min-h-[300px]"></div>
  </div>`
  return c.html(layout(content, { title: 'Shopping Cart', pageScript: '/static/js/cart.js' }))
})

pages.get('/checkout', async (c) => {
  const content = `
  <div class="max-w-6xl mx-auto px-4 py-6">
    <nav class="text-xs text-gray-400 mb-4"><a href="/" class="hover:text-brand-500">Home</a> <i class="fas fa-chevron-right mx-1 text-[8px]"></i> <a href="/cart" class="hover:text-brand-500">Cart</a> <i class="fas fa-chevron-right mx-1 text-[8px]"></i> <span class="text-navy-700">Checkout</span></nav>
    <h1 class="font-display font-700 text-2xl text-navy-900 mb-6">Checkout</h1>
    <div id="checkout-container" class="min-h-[300px]"></div>
  </div>`
  return c.html(layout(content, { title: 'Checkout', pageScript: '/static/js/checkout.js' }))
})

pages.get('/order-success', async (c) => {
  const content = `
  <div class="max-w-2xl mx-auto px-4 py-24 text-center">
    <div id="order-success-icon" class="w-20 h-20 rounded-full bg-emerald-50 flex items-center justify-center mx-auto mb-6">
      <i class="fas fa-check text-emerald-500 text-3xl"></i>
    </div>
    <h1 id="order-success-title" class="font-display font-700 text-2xl text-navy-900 mb-2">Order Placed Successfully!</h1>
    <p id="order-success-message" class="text-gray-500 mb-8">Your order has been sent to the supplier(s). You can track its status from your orders page.</p>
    <div class="flex items-center justify-center gap-3">
      <a href="/orders" class="bg-navy-800 hover:bg-navy-900 text-white font-medium px-6 py-3 rounded-lg transition">View My Orders</a>
      <a href="/products" class="border border-gray-200 hover:bg-gray-50 text-navy-700 font-medium px-6 py-3 rounded-lg transition">Continue Shopping</a>
    </div>
  </div>`
  return c.html(layout(content, { title: 'Order Confirmed', pageScript: '/static/js/order-success.js' }))
})

pages.get('/wishlist', async (c) => {
  const content = `
  <div class="max-w-6xl mx-auto px-4 py-6">
    <nav class="text-xs text-gray-400 mb-4"><a href="/" class="hover:text-brand-500">Home</a> <i class="fas fa-chevron-right mx-1 text-[8px]"></i> <span class="text-navy-700">Wishlist</span></nav>
    <h1 class="font-display font-700 text-2xl text-navy-900 mb-6"><i class="far fa-heart mr-2 text-brand-500"></i>My Wishlist</h1>
    <div id="wishlist-container" class="grid grid-cols-2 md:grid-cols-4 gap-5 min-h-[300px]"></div>
  </div>`
  return c.html(layout(content, { title: 'Wishlist', pageScript: '/static/js/wishlist.js' }))
})

pages.get('/orders', async (c) => {
  const content = `
  <div class="max-w-6xl mx-auto px-4 py-6">
    <nav class="text-xs text-gray-400 mb-4"><a href="/" class="hover:text-brand-500">Home</a> <i class="fas fa-chevron-right mx-1 text-[8px]"></i> <span class="text-navy-700">Orders</span></nav>
    <h1 class="font-display font-700 text-2xl text-navy-900 mb-6">My Orders</h1>
    <div id="orders-container" class="space-y-4 min-h-[300px]"></div>
  </div>`
  return c.html(layout(content, { title: 'My Orders', pageScript: '/static/js/orders.js' }))
})

pages.get('/orders/:id', async (c) => {
  const id = c.req.param('id')
  const content = `
  <div class="max-w-4xl mx-auto px-4 py-6">
    <nav class="text-xs text-gray-400 mb-4"><a href="/" class="hover:text-brand-500">Home</a> <i class="fas fa-chevron-right mx-1 text-[8px]"></i> <a href="/orders" class="hover:text-brand-500">Orders</a> <i class="fas fa-chevron-right mx-1 text-[8px]"></i> <span class="text-navy-700">#${id}</span></nav>
    <div id="order-detail" data-order-id="${id}" class="min-h-[300px]"></div>
  </div>`
  return c.html(layout(content, { title: 'Order Details', pageScript: '/static/js/order-detail.js' }))
})

export default pages
