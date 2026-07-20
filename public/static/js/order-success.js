(function () {
  const params = new URLSearchParams(window.location.search);
  const sessionId = params.get('session_id');
  const orderIds = params.get('order_ids');
  const paidDemo = params.get('paid');

  async function confirmStripe() {
    const titleEl = document.getElementById('order-success-title');
    const msgEl = document.getElementById('order-success-message');
    const iconEl = document.getElementById('order-success-icon');
    try {
      const res = await axios.get('/api/payments/confirm', { params: { session_id: sessionId, order_ids: orderIds } });
      if (res.data.paid) {
        titleEl.textContent = 'Payment Successful!';
        msgEl.textContent = 'Your payment was confirmed and the order has been placed with the supplier(s).';
      } else {
        titleEl.textContent = 'Order Placed — Payment Pending';
        msgEl.textContent = 'We could not confirm the payment yet. It may still be processing.';
        iconEl.className = 'w-20 h-20 rounded-full bg-amber-50 flex items-center justify-center mx-auto mb-6';
        iconEl.innerHTML = '<i class="fas fa-clock text-amber-500 text-3xl"></i>';
      }
    } catch (e) {}
  }

  if (sessionId && orderIds) {
    confirmStripe();
  } else if (paidDemo) {
    document.getElementById('order-success-title').textContent = 'Payment Successful! (Demo Mode)';
    document.getElementById('order-success-message').textContent = 'Your simulated payment succeeded and the order has been placed with the supplier(s). Connect a live Stripe key to process real payments.';
  }
})();
