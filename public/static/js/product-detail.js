(function () {
  // Thumbnail switching
  document.querySelectorAll('[data-thumb]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.getElementById('main-product-image').src = btn.dataset.src;
      document.querySelectorAll('[data-thumb]').forEach((b) => b.classList.remove('border-brand-500'));
      document.querySelectorAll('[data-thumb]').forEach((b) => b.classList.add('border-gray-100'));
      btn.classList.remove('border-gray-100');
      btn.classList.add('border-brand-500');
    });
  });

  // Tabs
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab-btn').forEach((b) => { b.classList.remove('tab-active'); b.classList.add('text-gray-500'); });
      document.querySelectorAll('.tab-content').forEach((tc) => tc.classList.add('hidden'));
      btn.classList.add('tab-active'); btn.classList.remove('text-gray-500');
      document.getElementById('tab-' + btn.dataset.tab).classList.remove('hidden');
    });
  });

  // Quantity stepper
  const qtyInput = document.getElementById('qty-input');
  const minQty = parseInt(qtyInput?.min || '1');
  document.getElementById('qty-minus')?.addEventListener('click', () => {
    const v = Math.max(minQty, parseInt(qtyInput.value || minQty) - 1);
    qtyInput.value = v;
  });
  document.getElementById('qty-plus')?.addEventListener('click', () => {
    const v = parseInt(qtyInput.value || minQty) + 1;
    qtyInput.value = v;
  });

  // Add to cart
  document.getElementById('add-to-cart-btn')?.addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    const productId = parseInt(btn.dataset.productId);
    const qty = parseInt(qtyInput?.value || minQty);
    btn.disabled = true;
    const original = btn.innerHTML;
    btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Adding...';
    try {
      await axios.post('/api/cart', { product_id: productId, quantity: qty });
      GTH.toast('Added to cart!');
      GTH.refreshCartBadge();
    } catch (err) {
      if (err.response && err.response.status === 401) {
        window.location.href = '/login?redirect=' + encodeURIComponent(window.location.pathname);
      } else {
        GTH.toast('Failed to add to cart', 'error');
      }
    } finally {
      btn.disabled = false;
      btn.innerHTML = original;
    }
  });

  // Wishlist
  document.getElementById('wishlist-toggle-btn')?.addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    const productId = parseInt(btn.dataset.productId);
    try {
      const res = await axios.post('/api/wishlist', { product_id: productId });
      const icon = btn.querySelector('i');
      if (res.data.wishlisted) {
        icon.classList.remove('far'); icon.classList.add('fas','text-brand-500');
        btn.querySelector('span') || (btn.lastChild.textContent = ' Saved to Wishlist');
        GTH.toast('Added to wishlist');
      } else {
        icon.classList.add('far'); icon.classList.remove('fas','text-brand-500');
        GTH.toast('Removed from wishlist', 'info');
      }
    } catch (err) {
      if (err.response && err.response.status === 401) window.location.href = '/login?redirect=' + encodeURIComponent(window.location.pathname);
      else GTH.toast('Something went wrong', 'error');
    }
  });

  document.getElementById('contact-supplier-btn')?.addEventListener('click', () => {
    GTH.toast('Messaging feature coming soon! Please use RFQ to request quotes.', 'info');
  });
})();
