(function () {
  const container = document.getElementById('conversations-list');

  function timeAgoSafe(d) {
    try { return GTH.timeAgo(d); } catch (e) { return d; }
  }

  async function load() {
    container.innerHTML = '<div class="p-6 space-y-3">' + Array(4).fill('<div class="skeleton h-16 rounded-lg"></div>').join('') + '</div>';
    try {
      const res = await axios.get('/api/messages/conversations');
      const { conversations, is_seller } = res.data;
      if (!conversations.length) {
        container.innerHTML = `<div class="py-20 text-center text-gray-400">
          <i class="fas fa-inbox text-4xl mb-3"></i>
          <p>No conversations yet.</p>
          <p class="text-sm mt-1">${is_seller ? 'Buyers who contact you will appear here.' : 'Visit a supplier storefront or product page and click "Contact Supplier" to start a conversation.'}</p>
        </div>`;
        return;
      }
      container.innerHTML = conversations.map((c) => {
        const otherName = is_seller ? (c.buyer_company || c.buyer_name) : (c.seller_company || c.seller_name);
        const unread = is_seller ? c.seller_unread : c.buyer_unread;
        return `
        <a href="/messages/${c.id}" class="flex items-center gap-4 px-5 py-4 border-b border-gray-50 last:border-0 hover:bg-gray-50 transition">
          <div class="w-11 h-11 rounded-full bg-navy-700 text-white flex items-center justify-center font-bold shrink-0">${(otherName || '?')[0]}</div>
          <div class="flex-1 min-w-0">
            <div class="flex items-center justify-between gap-2">
              <p class="font-medium text-navy-900 truncate">${otherName || 'Unknown'}</p>
              <span class="text-xs text-gray-400 shrink-0">${timeAgoSafe(c.last_message_at)}</span>
            </div>
            <p class="text-sm text-gray-500 truncate">${c.subject || ''}</p>
            <p class="text-sm text-gray-400 truncate">${c.last_message || ''}</p>
          </div>
          ${unread > 0 ? `<span class="bg-brand-500 text-white text-xs font-bold rounded-full w-5 h-5 flex items-center justify-center shrink-0">${unread}</span>` : ''}
        </a>`;
      }).join('');
    } catch (err) {
      container.innerHTML = '<p class="text-red-400 text-center py-16">Failed to load messages.</p>';
    }
  }
  load();
})();
