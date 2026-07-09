// ============================================================
// Common utilities shared across all pages
// ============================================================

const GTH = {
  user: null,

  async init() {
    await this.loadUser();
    this.renderAuthArea();
    await this.refreshCartBadge();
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
            <div class="border-t border-gray-100 my-1"></div>
            <button id="logout-btn" class="w-full text-left block px-4 py-2 text-sm text-red-600 hover:bg-red-50"><i class="fas fa-sign-out-alt mr-2 w-4"></i>Sign Out</button>
          </div>
        </div>`;
      const btn = document.getElementById('user-menu-btn');
      const menu = document.getElementById('user-menu');
      btn?.addEventListener('click', (e) => { e.stopPropagation(); menu.classList.toggle('hidden'); });
      document.addEventListener('click', () => menu?.classList.add('hidden'));
      document.getElementById('logout-btn')?.addEventListener('click', async () => {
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
  }
};

document.addEventListener('DOMContentLoaded', () => GTH.init());
