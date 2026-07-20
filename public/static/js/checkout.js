(function () {
  const container = document.getElementById('checkout-container');

  async function load() {
    container.innerHTML = '<div class="skeleton h-60 rounded-xl"></div>';
    try {
      const res = await axios.get('/api/cart');
      const { items, subtotal } = res.data;
      if (!items.length) {
        container.innerHTML = `<div class="bg-white rounded-xl border border-gray-100 py-20 text-center">
          <p class="text-gray-400 mb-4">Your cart is empty.</p>
          <a href="/products" class="text-brand-500 hover:underline">Browse products</a>
        </div>`;
        return;
      }

      const bySupplier = {};
      items.forEach((i) => {
        if (!bySupplier[i.supplier_id]) bySupplier[i.supplier_id] = { name: i.supplier_name, items: [] };
        bySupplier[i.supplier_id].items.push(i);
      });

      container.innerHTML = `
        <div class="grid lg:grid-cols-[1fr_360px] gap-6">
          <div class="space-y-5">
            <div class="bg-white rounded-xl border border-gray-100 p-6">
              <h3 class="font-semibold text-navy-900 mb-4"><i class="fas fa-location-dot mr-2 text-brand-500"></i>Shipping Information</h3>
              <form id="checkout-form" class="space-y-4">
                <div>
                  <label class="text-sm font-medium text-navy-700 block mb-1.5">Shipping Address *</label>
                  <textarea name="shipping_address" required rows="2" placeholder="Street address, city, postal code" class="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm"></textarea>
                </div>
                <div>
                  <label class="text-sm font-medium text-navy-700 block mb-1.5">Country *</label>
                  <input name="shipping_country" required type="text" placeholder="United States" class="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm" />
                </div>
                <div>
                  <label class="text-sm font-medium text-navy-700 block mb-1.5">Incoterm</label>
                  <select name="incoterm" class="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm">
                    <option value="FOB">FOB (Free On Board)</option>
                    <option value="CIF">CIF (Cost, Insurance & Freight)</option>
                    <option value="EXW">EXW (Ex Works)</option>
                    <option value="DDP">DDP (Delivered Duty Paid)</option>
                  </select>
                </div>
                <div>
                  <label class="text-sm font-medium text-navy-700 block mb-1.5">Payment Method</label>
                  <select name="payment_method" id="payment-method-select" class="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm">
                    <option value="card">Credit / Debit Card (Stripe)</option>
                    <option value="bank_transfer">Bank Transfer / T/T</option>
                    <option value="trade_assurance">Trade Assurance (Escrow)</option>
                  </select>
                  <p id="payment-mode-note" class="text-xs text-gray-400 mt-1.5"></p>
                </div>
                <div>
                  <label class="text-sm font-medium text-navy-700 block mb-1.5">Order Notes</label>
                  <textarea name="notes" rows="2" placeholder="Special instructions for the supplier..." class="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm"></textarea>
                </div>
              </form>
            </div>

            ${Object.values(bySupplier).map((grp) => `
              <div class="bg-white rounded-xl border border-gray-100 p-6">
                <h4 class="font-medium text-navy-800 mb-3"><i class="fas fa-shop mr-2 text-gray-400"></i>${grp.name}</h4>
                ${grp.items.map((i) => `
                  <div class="flex items-center justify-between text-sm py-2 border-b border-gray-50 last:border-0">
                    <span class="text-gray-600">${i.title} × ${i.quantity}</span>
                    <span class="font-medium text-navy-800">$${(i.price_min * i.quantity).toFixed(2)}</span>
                  </div>`).join('')}
              </div>`).join('')}
          </div>

          <div class="bg-white rounded-xl border border-gray-100 p-6 h-fit sticky top-20">
            <h3 class="font-semibold text-navy-900 mb-4">Order Total</h3>
            <div class="flex justify-between text-sm mb-2"><span class="text-gray-500">Subtotal</span><span class="font-medium">$${subtotal.toFixed(2)}</span></div>
            <div class="flex justify-between text-sm mb-4"><span class="text-gray-500">Shipping</span><span class="text-emerald-600">Free (Est.)</span></div>
            <div class="border-t border-gray-100 pt-4 flex justify-between font-semibold text-navy-900 text-lg mb-5">
              <span>Total</span><span>$${subtotal.toFixed(2)}</span>
            </div>
            <button id="place-order-btn" class="w-full bg-brand-500 hover:bg-brand-600 text-white font-semibold py-3 rounded-lg transition">
              <i class="fas fa-lock mr-2"></i>Place Order
            </button>
            <p class="text-xs text-gray-400 text-center mt-3"><i class="fas fa-shield-halved mr-1"></i>Secured by Trade Assurance</p>
          </div>
        </div>`;

      // Show which payment mode is active
      try {
        const cfg = await axios.get('/api/payments/config');
        const note = document.getElementById('payment-mode-note');
        if (cfg.data.provider === 'stripe') {
          note.innerHTML = '<i class="fas fa-lock mr-1"></i>Secure card payment powered by Stripe.';
        } else {
          note.innerHTML = '<i class="fas fa-flask mr-1"></i>Demo mode: card payments are simulated (no real charge) until a live Stripe key is configured.';
        }
      } catch (e) {}

      document.getElementById('place-order-btn').addEventListener('click', async () => {
        const form = document.getElementById('checkout-form');
        if (!form.checkValidity()) { form.reportValidity(); return; }
        const fd = new FormData(form);
        const payload = Object.fromEntries(fd.entries());
        const btn = document.getElementById('place-order-btn');
        btn.disabled = true;
        btn.innerHTML = '<i class="fas fa-spinner fa-spin mr-2"></i>Processing...';
        try {
          const orderRes = await axios.post('/api/orders', payload);
          const orderIds = (orderRes.data.orders || []).map((o) => o.id);

          if (payload.payment_method === 'card' && orderIds.length) {
            btn.innerHTML = '<i class="fas fa-spinner fa-spin mr-2"></i>Redirecting to payment...';
            const payRes = await axios.post('/api/payments/checkout', { order_ids: orderIds });
            if (payRes.data.provider === 'stripe' && payRes.data.checkout_url) {
              window.location.href = payRes.data.checkout_url;
              return;
            }
            // Demo mode: payment already marked as succeeded server-side
            window.location.href = '/order-success?paid=1';
            return;
          }

          window.location.href = '/order-success';
        } catch (err) {
          GTH.toast(err.response?.data?.error || 'Failed to place order', 'error');
          btn.disabled = false;
          btn.innerHTML = '<i class="fas fa-lock mr-2"></i>Place Order';
        }
      });
    } catch (err) {
      if (err.response && err.response.status === 401) window.location.href = '/login?redirect=/checkout';
      else container.innerHTML = '<p class="text-red-400 text-center py-16">Failed to load checkout.</p>';
    }
  }
  load();
})();
