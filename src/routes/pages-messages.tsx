import { Hono } from 'hono'
import { layout } from '../lib/layout'
import type { AppBindings, AppVariables } from '../lib/middleware'

const pages = new Hono<{ Bindings: AppBindings; Variables: AppVariables }>()

pages.get('/messages', async (c) => {
  const user = c.get('user')
  if (!user) return c.redirect('/login?redirect=/messages')

  const content = `
  <div class="max-w-6xl mx-auto px-4 py-6">
    <nav class="text-xs text-gray-400 mb-4"><a href="/" class="hover:text-brand-500">Home</a> <i class="fas fa-chevron-right mx-1 text-[8px]"></i> <span class="text-navy-700">Messages</span></nav>
    <h1 class="font-display font-700 text-2xl text-navy-900 mb-6"><i class="fas fa-comments mr-2 text-brand-500"></i>Messages</h1>
    <div id="conversations-list" class="bg-white rounded-xl border border-gray-100 overflow-hidden min-h-[300px]"></div>
  </div>`
  return c.html(layout(content, { title: 'Messages', pageScript: '/static/js/messages.js' }))
})

pages.get('/messages/:id', async (c) => {
  const user = c.get('user')
  if (!user) return c.redirect('/login?redirect=' + encodeURIComponent(c.req.path))
  const id = c.req.param('id')

  const content = `
  <div class="max-w-4xl mx-auto px-4 py-6">
    <nav class="text-xs text-gray-400 mb-4"><a href="/" class="hover:text-brand-500">Home</a> <i class="fas fa-chevron-right mx-1 text-[8px]"></i> <a href="/messages" class="hover:text-brand-500">Messages</a> <i class="fas fa-chevron-right mx-1 text-[8px]"></i> <span class="text-navy-700">Conversation</span></nav>
    <div id="conversation-thread" data-conversation-id="${id}" class="min-h-[400px]"></div>
  </div>`
  return c.html(layout(content, { title: 'Conversation', pageScript: '/static/js/message-thread.js' }))
})

export default pages
