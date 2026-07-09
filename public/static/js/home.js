document.addEventListener('DOMContentLoaded', () => {
  const form = document.getElementById('hero-search-form');
  if (form) {
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const q = document.getElementById('hero-search-input').value.trim();
      window.location.href = '/products' + (q ? `?q=${encodeURIComponent(q)}` : '');
    });
  }

  document.body.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-wishlist-btn]');
    if (!btn) return;
    e.preventDefault();
    e.stopPropagation();
    try {
      const res = await axios.post('/api/wishlist', { product_id: parseInt(btn.dataset.productId) });
      const icon = btn.querySelector('i');
      if (res.data.wishlisted) {
        icon.classList.remove('far');
        icon.classList.add('fas', 'text-brand-500');
        GTH.toast('Added to wishlist');
      } else {
        icon.classList.add('far');
        icon.classList.remove('fas', 'text-brand-500');
        GTH.toast('Removed from wishlist', 'info');
      }
    } catch (err) {
      if (err.response && err.response.status === 401) {
        window.location.href = '/login?redirect=/';
      } else {
        GTH.toast('Something went wrong', 'error');
      }
    }
  });
});
