// ============================================================
// Common utilities shared across all pages
// ============================================================

const GTH = {
  user: null,

  async init() {
    await this.loadUser();
    this.renderAuthArea();
    await this.refreshCartBadge();
    await this.refreshMessageBadge();
    this.bindGlobalSearch();
    this.bindCategoryMenu();
  },

  async loadUser() {
    try {
      const res = await axios.get('/api/auth/me');
      this.user = res.data.user;
    } catch (e) {
      this.user = null;
    }
  },

  renderAuthArea() {
    const el = document.getElementById('auth-area');
    if (!el) return;
    if (this.user) {
      const roleLabel = {
        buyer: 'Buyer', dropshipper: 'Dropshipper', manufacturer: 'Manufacturer',
        wholesaler: 'Wholesaler', admin: 'Admin'
      }[this.user.role] || this.user.role;
      const initials = this.user.full_name.split(' ').map(n => n[0]).slice(0,2).join('').toUpperCase();
      el.innerHTML = `
        <div class="relative">
          <button id="user-menu-btn" class="flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-gray-100 transition">
            <div class="w-8 h-8 rounded-full bg-navy-700 text-white flex items-center justify-center text-xs font-bold">${initials}</div>
            <div class="hidden md:block text-left">
              <div class="text-xs font-semibold text-navy-800 leading-tight">${this.user.full_name}</div>
              <div class="text-[10px] text-gray-400 leading-tight">${roleLabel}</div>
            </div>
            <i class="fas fa-chevron-down text-xs text-gray-400"></i>
          </button>
          <div id="user-menu" class="hidden absolute right-0 top-11 w-56 bg-white shadow-cardHover rounded-xl border border-gray-100 py-2 z-50">
            <a href="/dashboard" class="block px-4 py-2 text-sm text-navy-700 hover:bg-gray-50"><i class="fas fa-gauge mr-2 w-4"></i>Dashboard</a>
            <a href="/orders" class="block px-4 py-2 text-sm text-navy-700 hover:bg-gray-50"><i class="fas fa-box mr-2 w-4"></i>My Orders</a>
            ${['manufacturer','wholesaler'].includes(this.user.role) ? '<a href="/dashboard/products" class="block px-4 py-2 text-sm text-navy-700 hover:bg-gray-50"><i class="fas fa-boxes-stacked mr-2 w-4"></i>My Products</a>' : ''}
            ${['manufacturer','wholesaler'].includes(this.user.role) ? '<a href="/dashboard/rfqs" class="block px-4 py-2 text-sm text-navy-700 hover:bg-gray-50"><i class="fas fa-file-invoice mr-2 w-4"></i>RFQ Requests</a>' : '<a href="/rfq/my" class="block px-4 py-2 text-sm text-navy-700 hover:bg-gray-50"><i class="fas fa-file-invoice mr-2 w-4"></i>My RFQs</a>'}
            <a href="/wishlist" class="block px-4 py-2 text-sm text-navy-700 hover:bg-gray-50"><i class="fas fa-heart mr-2 w-4"></i>Wishlist</a>
            <a href="/messages" class="block px-4 py-2 text-sm text-navy-700 hover:bg-gray-50"><i class="fas fa-comments mr-2 w-4"></i>Messages</a>
            ${['manufacturer','wholesaler'].includes(this.user.role) ? '<a href="/dashboard/stores" class="block px-4 py-2 text-sm text-navy-700 hover:bg-gray-50"><i class="fas fa-plug mr-2 w-4"></i>Connected Stores</a>' : '<a href="/sourcing" class="block px-4 py-2 text-sm text-navy-700 hover:bg-gray-50"><i class="fas fa-magnifying-glass-dollar mr-2 w-4"></i>Product Sourcing</a>'}
            <div class="border-t border-gray-100 my-1"></div>
            <button id="logout-btn" class="w-full text-left block px-4 py-2 text-sm text-red-600 hover:bg-red-50"><i class="fas fa-sign-out-alt mr-2 w-4"></i>Sign Out</button>
          </div>
        </div>`;
      const btn = document.getElementById('user-menu-btn');
      const menu = document.getElementById('user-menu');
      btn?.addEventListener('click', (e) => { e.stopPropagation(); menu.classList.toggle('hidden'); });
      document.addEventListener('click', () => menu?.classList.add('hidden'));
      document.getElementById('logout-btn')?.addEventListener('click', async () => {
        try {
          if (window.GTHFirebase?.signOutFirebase) await window.GTHFirebase.signOutFirebase();
        } catch (e) {}
        await axios.post('/api/auth/logout');
        window.location.href = '/';
      });
    }
  },

  async refreshCartBadge() {
    const badge = document.getElementById('cart-badge');
    if (!badge) return;
    try {
      const res = await axios.get('/api/cart/count');
      const count = res.data.count || 0;
      if (count > 0) {
        badge.textContent = count > 99 ? '99+' : count;
        badge.classList.remove('hidden');
        badge.classList.add('flex');
      }
    } catch (e) {}
  },

  async refreshMessageBadge() {
    const badge = document.getElementById('msg-badge');
    if (!badge || !this.user) return;
    try {
      const res = await axios.get('/api/messages/unread-count');
      const count = res.data.count || 0;
      if (count > 0) {
        badge.textContent = count > 99 ? '99+' : count;
        badge.classList.remove('hidden');
        badge.classList.add('flex');
      }
    } catch (e) {}
  },

  bindGlobalSearch() {
    const form = document.getElementById('global-search-form');
    if (!form) return;
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const q = document.getElementById('global-search-input').value.trim();
      window.location.href = '/products' + (q ? `?q=${encodeURIComponent(q)}` : '');
    });
  },

  async bindCategoryMenu() {
    const btn = document.getElementById('cat-menu-btn');
    const menu = document.getElementById('cat-menu');
    if (!btn || !menu) return;
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      if (menu.classList.contains('hidden')) {
        if (!menu.dataset.loaded) {
          try {
            const res = await axios.get('/api/categories');
            const cats = res.data.categories || [];
            menu.innerHTML = cats.map(c => `
              <a href="/products?category=${c.slug}" class="flex items-center gap-3 px-4 py-2.5 hover:bg-brand-50 text-sm text-navy-700 hover:text-brand-600 transition">
                <i class="${c.icon || 'fas fa-tag'} w-5 text-center text-navy-400"></i>${c.name}
              </a>`).join('');
            menu.dataset.loaded = '1';
          } catch (err) {
            menu.innerHTML = '<div class="px-4 py-2 text-sm text-gray-400">Failed to load</div>';
          }
        }
        menu.classList.remove('hidden');
      } else {
        menu.classList.add('hidden');
      }
    });
    document.addEventListener('click', () => menu.classList.add('hidden'));
  },

  toast(message, type = 'success') {
    const container = document.getElementById('toast-container');
    if (!container) return;
    const colors = {
      success: 'bg-emerald-600', error: 'bg-red-600', info: 'bg-navy-700', warning: 'bg-amber-500'
    };
    const icons = {
      success: 'fa-circle-check', error: 'fa-circle-exclamation', info: 'fa-circle-info', warning: 'fa-triangle-exclamation'
    };
    const el = document.createElement('div');
    el.className = `toast ${colors[type]} text-white px-4 py-3 rounded-lg shadow-lg flex items-center gap-2 text-sm max-w-xs`;
    el.innerHTML = `<i class="fas ${icons[type]}"></i><span>${message}</span>`;
    container.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.3s';
      setTimeout(() => el.remove(), 300);
    }, 3000);
  },

  formatPrice(min, max, currency = 'USD') {
    const symbol = { USD: '$', EUR: '€', GBP: '£', CNY: '¥' }[currency] || '$';
    if (max && max > min) {
      return `${symbol}${this.formatNum(min)} - ${symbol}${this.formatNum(max)}`;
    }
    return `${symbol}${this.formatNum(min)}`;
  },

  formatNum(n) {
    return Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  },

  timeAgo(dateStr) {
    if (typeof dayjs === 'undefined') return dateStr;
    return dayjs(dateStr).fromNow ? dayjs(dateStr).fromNow() : dateStr;
  },

  starHtml(rating) {
    const full = Math.floor(rating);
    const half = rating - full >= 0.5;
    let html = '';
    for (let i = 0; i < full; i++) html += '<i class="fas fa-star"></i>';
    if (half) html += '<i class="fas fa-star-half-alt"></i>';
    for (let i = full + (half ? 1 : 0); i < 5; i++) html += '<i class="far fa-star"></i>';
    return html;
  },

  countryFlag(country) {
    const flags = {
      'United States': '🇺🇸', 'China': '🇨🇳', 'Germany': '🇩🇪', 'India': '🇮🇳', 'United Kingdom': '🇬🇧',
      'Vietnam': '🇻🇳', 'Italy': '🇮🇹', 'Turkey': '🇹🇷', 'South Korea': '🇰🇷', 'Japan': '🇯🇵',
      'Mexico': '🇲🇽', 'Brazil': '🇧🇷', 'Spain': '🇪🇸', 'France': '🇫🇷', 'Indonesia': '🇮🇩',
      'Thailand': '🇹🇭', 'Poland': '🇵🇱', 'Netherlands': '🇳🇱', 'Canada': '🇨🇦', 'UAE': '🇦🇪',
      'Pakistan': '🇵🇰', 'Bangladesh': '🇧🇩', 'Malaysia': '🇲🇾', 'Taiwan': '🇹🇼'
    };
    return flags[country] || '🌍';
  },

  // Opens a "Contact Supplier" compose modal. opts: { supplierId, supplierName, productId, productTitle }
  openContactModal(opts) {
    if (!this.user) {
      window.location.href = '/login?redirect=' + encodeURIComponent(window.location.pathname);
      return;
    }
    let modal = document.getElementById('gth-contact-modal');
    if (modal) modal.remove();
    modal = document.createElement('div');
    modal.id = 'gth-contact-modal';
    modal.className = 'fixed inset-0 bg-black/40 z-[95] flex items-center justify-center p-4';
    modal.innerHTML = `
      <div class="bg-white rounded-2xl w-full max-w-md">
        <div class="flex items-center justify-between px-6 py-4 border-b border-gray-100">
          <h3 class="font-semibold text-navy-900">Contact ${opts.supplierName || 'Supplier'}</h3>
          <button id="gth-contact-close" class="text-gray-400 hover:text-gray-600"><i class="fas fa-times text-lg"></i></button>
        </div>
        <form id="gth-contact-form" class="p-6 space-y-3">
          ${opts.productTitle ? `<p class="text-xs text-gray-400">Regarding: <span class="text-navy-700 font-medium">${opts.productTitle}</span></p>` : ''}
          <textarea id="gth-contact-message" rows="4" required placeholder="Hi, I'm interested in your products. Could you share more details on pricing and MOQ?" class="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm"></textarea>
          <button type="submit" class="w-full bg-brand-500 hover:bg-brand-600 text-white font-semibold py-2.5 rounded-lg transition">
            <i class="fas fa-paper-plane mr-2"></i>Send Message
          </button>
        </form>
      </div>`;
    document.body.appendChild(modal);
    document.getElementById('gth-contact-close').addEventListener('click', () => modal.remove());
    modal.addEventListener('click', (e) => { if (e.target === modal) modal.remove(); });
    document.getElementById('gth-contact-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const message = document.getElementById('gth-contact-message').value.trim();
      if (!message) return;
      const btn = e.target.querySelector('button[type="submit"]');
      btn.disabled = true;
      btn.innerHTML = '<i class="fas fa-spinner fa-spin mr-2"></i>Sending...';
      try {
        const res = await axios.post('/api/messages/start', {
          supplier_id: opts.supplierId,
          product_id: opts.productId || null,
          message
        });
        modal.remove();
        GTH.toast('Message sent! View it in your Messages inbox.');
        setTimeout(() => { window.location.href = '/messages/' + res.data.conversation_id; }, 600);
      } catch (err) {
        GTH.toast(err.response?.data?.error || 'Failed to send message', 'error');
        btn.disabled = false;
        btn.innerHTML = '<i class="fas fa-paper-plane mr-2"></i>Send Message';
      }
    });
  }
};

document.addEventListener('DOMContentLoaded', () => GTH.init());
