(function () {
  const el = document.getElementById('conversation-thread');
  const conversationId = el.dataset.conversationId;
  let currentUserId = null;

  function bubble(msg) {
    const mine = msg.sender_id === currentUserId;
    return `
    <div class="flex ${mine ? 'justify-end' : 'justify-start'} mb-3">
      <div class="max-w-[70%] ${mine ? 'bg-brand-500 text-white' : 'bg-gray-100 text-navy-800'} rounded-2xl px-4 py-2.5 text-sm">
        ${!mine ? `<p class="text-xs font-semibold mb-1 opacity-70">${msg.sender_name}</p>` : ''}
        <p class="whitespace-pre-line">${msg.body}</p>
        <p class="text-[10px] mt-1 opacity-60 text-right">${GTH.timeAgo ? GTH.timeAgo(msg.created_at) : msg.created_at}</p>
      </div>
    </div>`;
  }

  async function load() {
    el.innerHTML = '<div class="skeleton h-96 rounded-xl"></div>';
    try {
      const me = await axios.get('/api/auth/me');
      currentUserId = me.data.user?.id;

      const res = await axios.get('/api/messages/' + conversationId);
      const { conversation, messages } = res.data;
      const isSeller = currentUserId === conversation.seller_user_id;
      const otherName = isSeller ? (conversation.buyer_company || conversation.buyer_name) : (conversation.seller_company || conversation.seller_name);

      el.innerHTML = `
        <div class="bg-white rounded-xl border border-gray-100 overflow-hidden flex flex-col h-[70vh]">
          <div class="px-5 py-4 border-b border-gray-100 flex items-center gap-3">
            <div class="w-10 h-10 rounded-full bg-navy-700 text-white flex items-center justify-center font-bold">${(otherName || '?')[0]}</div>
            <div>
              <p class="font-semibold text-navy-900">${otherName || 'Unknown'}</p>
              ${conversation.product_title ? `<a href="/products/${conversation.product_slug}" class="text-xs text-brand-500 hover:underline">Re: ${conversation.product_title}</a>` : `<p class="text-xs text-gray-400">${conversation.subject || ''}</p>`}
            </div>
          </div>
          <div id="messages-scroll" class="flex-1 overflow-y-auto p-5">
            ${messages.map(bubble).join('')}
          </div>
          <form id="reply-form" class="border-t border-gray-100 p-4 flex gap-2">
            <input id="reply-input" type="text" placeholder="Type your message..." required class="flex-1 border border-gray-200 rounded-lg px-3 py-2.5 text-sm" />
            <button type="submit" class="bg-brand-500 hover:bg-brand-600 text-white font-medium px-5 py-2.5 rounded-lg text-sm transition">
              <i class="fas fa-paper-plane"></i>
            </button>
          </form>
        </div>`;

      const scroll = document.getElementById('messages-scroll');
      scroll.scrollTop = scroll.scrollHeight;

      document.getElementById('reply-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const input = document.getElementById('reply-input');
        const msg = input.value.trim();
        if (!msg) return;
        input.value = '';
        try {
          await axios.post(`/api/messages/${conversationId}/reply`, { message: msg });
          load();
        } catch (err) {
          GTH.toast('Failed to send message', 'error');
        }
      });
    } catch (err) {
      if (err.response && err.response.status === 401) window.location.href = '/login';
      else el.innerHTML = '<p class="text-red-400 text-center py-16">Failed to load conversation.</p>';
    }
  }
  load();
})();
