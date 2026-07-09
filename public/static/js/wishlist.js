(function () {
  const container = document.getElementById('wishlist-container');

  function card(item) {
    const img = item.main_image || `https://placehold.co/400x400/eef2f9/2f5faa?text=${encodeURIComponent((item.title||'Item').substring(0,15))}`;
    return `
    <div class="bg-white rounded-xl border border-gray-100 hover:shadow-cardHover transition overflow-hidden relative group">
      <a href="/products/${item.slug}">
        <img src="${img}" class="w-full h-40 object-cover" onerror="this.src='https://placehold.co/400x400'"/>
      </a>
      <button data-wishlist-id="${item.wishlist_id}" class="absolute top-2 right-2 w-8 h-8 rounded-full bg-white/90 hover:bg-white flex items-center justify-center shadow">
        <i class="fas fa-trash text-red-400 text-xs"></i>
      </button>
      <div class="p-3">
        <a href="/products/${item.slug}" class="text-sm font-medium text-navy-800 line-clamp-2 mb-1 block hover:text-brand-500">${item.title}</a>
        <p class="text-brand-600 font-bold text-sm">$${Number(item.price_min).toFixed(2)}</p>
      </div>
    </div>`;
  }

  async function load() {
    container.innerHTML = Array(4).fill('<div class="bg-white rounded-xl border border-gray-100 h-60 skeleton"></div>').join('');
    try {
      const res = await axios.get('/api/wishlist');
      const { items } = res.data;
      container.innerHTML = items.length ? items.map(card).join('') : `<div class="col-span-full text-center py-20 text-gray-400"><i class="far fa-heart text-4xl mb-3"></i><p>Your wishlist is empty.</p></div>`;

      document.querySelectorAll('[data-wishlist-id]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          await axios.delete(`/api/wishlist/${btn.dataset.wishlistId}`);
          GTH.toast('Removed from wishlist', 'info');
          load();
        });
      });
    } catch (err) {
      if (err.response && err.response.status === 401) window.location.href = '/login?redirect=/wishlist';
      else container.innerHTML = '<p class="text-red-400 text-center py-16 col-span-full">Failed to load wishlist.</p>';
    }
  }
  load();
})();
