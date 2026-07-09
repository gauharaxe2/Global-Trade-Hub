(function () {
  const container = document.getElementById('cart-container');

  function itemRow(item) {
    const img = item.main_image || `https://placehold.co/100x100/eef2f9/2f5faa?text=${encodeURIComponent((item.title||'Item').substring(0,10))}`;
    return `
    <div class="flex items-center gap-4 py-4 border-b border-gray-50 last:border-0" data-cart-item="${item.cart_id}">
      <img src="${img}" class="w-16 h-16 rounded-lg object-cover shrink-0" onerror="this.src='https://placehold.co/100x100'"/>
      <div class="flex-1 min-w-0">
        <a href="/products/${item.slug}" class="font-medium text-navy-800 hover:text-brand-500 line-clamp-1">${item.title}</a>
        <p class="text-xs text-gray-400 mt-0.5">Sold by ${item.supplier_name}</p>
        <p class="text-brand-600 font-semibold mt-1">$${Number(item.price_min).toFixed(2)} <span class="text-xs text-gray-400 font-normal">/ ${item.unit}</span></p>
      </div>
      <div class="flex items-center border border-gray-200 rounded-lg">
        <button data-qty-minus class="w-8 h-8 flex items-center justify-center text-gray-500 hover:bg-gray-50">−</button>
        <input data-qty-input type="number" value="${item.quantity}" min="${item.min_order_qty}" class="w-14 h-8 text-center border-x border-gray-200 outline-none text-sm" />
        <button data-qty-plus class="w-8 h-8 flex items-center justify-center text-gray-500 hover:bg-gray-50">+</button>
      </div>
      <p class="w-24 text-right font-semibold text-navy-800">$${(item.price_min * item.quantity).toFixed(2)}</p>
      <button data-remove-item class="text-gray-300 hover:text-red-500 transition"><i class="fas fa-trash"></i></button>
    </div>`;
  }

  async function load() {
    container.innerHTML = '<div class="skeleton h-60 rounded-xl"></div>';
    try {
      const res = await axios.get('/api/cart');
      const { items, subtotal } = res.data;
      if (!items.length) {
        container.innerHTML = `
          <div class="bg-white rounded-xl border border-gray-100 py-20 text-center">
            <i class="fas fa-cart-shopping text-5xl text-gray-200 mb-4"></i>
            <p class="text-gray-400 mb-4">Your cart is empty</p>
            <a href="/products" class="bg-brand-500 hover:bg-brand-600 text-white font-medium px-6 py-3 rounded-lg transition">Browse Products</a>
          </div>`;
        return;
      }

      container.innerHTML = `
        <div class="grid lg:grid-cols-[1fr_320px] gap-6">
          <div class="bg-white rounded-xl border border-gray-100 p-5" id="cart-items-list">
            ${items.map(itemRow).join('')}
          </div>
          <div class="bg-white rounded-xl border border-gray-100 p-5 h-fit sticky top-20">
            <h3 class="font-semibold text-navy-900 mb-4">Order Summary</h3>
            <div class="flex justify-between text-sm mb-2"><span class="text-gray-500">Subtotal</span><span id="cart-subtotal" class="font-medium text-navy-800">$${subtotal.toFixed(2)}</span></div>
            <div class="flex justify-between text-sm mb-4"><span class="text-gray-500">Shipping</span><span class="text-gray-400">Calculated at checkout</span></div>
            <div class="border-t border-gray-100 pt-4 flex justify-between font-semibold text-navy-900 mb-5">
              <span>Total</span><span id="cart-total">$${subtotal.toFixed(2)}</span>
            </div>
            <a href="/checkout" class="block text-center bg-brand-500 hover:bg-brand-600 text-white font-semibold py-3 rounded-lg transition">Proceed to Checkout</a>
            <a href="/products" class="block text-center text-sm text-gray-500 hover:text-brand-500 mt-3">Continue Shopping</a>
          </div>
        </div>`;

      bindItemEvents(items);
    } catch (err) {
      if (err.response && err.response.status === 401) {
        window.location.href = '/login?redirect=/cart';
      } else {
        container.innerHTML = '<p class="text-red-400 text-center py-16">Failed to load cart.</p>';
      }
    }
  }

  function bindItemEvents(items) {
    document.querySelectorAll('[data-cart-item]').forEach((row) => {
      const cartId = row.dataset.cartItem;
      const item = items.find((i) => String(i.cart_id) === cartId);
      const qtyInput = row.querySelector('[data-qty-input]');
      const priceCell = row.querySelector('p.w-24');

      async function updateQty(newQty) {
        newQty = Math.max(item.min_order_qty, newQty);
        qtyInput.value = newQty;
        priceCell.textContent = `$${(item.price_min * newQty).toFixed(2)}`;
        try {
          await axios.put(`/api/cart/${cartId}`, { quantity: newQty });
          refreshTotals();
        } catch (e) {}
      }

      row.querySelector('[data-qty-minus]').addEventListener('click', () => updateQty(parseInt(qtyInput.value) - 1));
      row.querySelector('[data-qty-plus]').addEventListener('click', () => updateQty(parseInt(qtyInput.value) + 1));
      qtyInput.addEventListener('change', () => updateQty(parseInt(qtyInput.value) || item.min_order_qty));

      row.querySelector('[data-remove-item]').addEventListener('click', async () => {
        await axios.delete(`/api/cart/${cartId}`);
        GTH.toast('Item removed', 'info');
        load();
        GTH.refreshCartBadge();
      });
    });
  }

  async function refreshTotals() {
    const res = await axios.get('/api/cart');
    document.getElementById('cart-subtotal').textContent = `$${res.data.subtotal.toFixed(2)}`;
    document.getElementById('cart-total').textContent = `$${res.data.subtotal.toFixed(2)}`;
    GTH.refreshCartBadge();
  }

  load();
})();
