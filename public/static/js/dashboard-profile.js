(function () {
  const container = document.getElementById('profile-form-container');

  async function load() {
    container.innerHTML = '<div class="skeleton h-80 rounded-lg"></div>';
    try {
      const res = await axios.get('/api/dashboard/stats');
      const s = res.data.supplier;
      container.innerHTML = `
        <form id="profile-form" class="space-y-4 max-w-2xl">
          <div class="grid sm:grid-cols-2 gap-4">
            <div>
              <label class="text-sm font-medium text-navy-700 block mb-1.5">Company Name</label>
              <input name="company_name" type="text" value="${s.company_name || ''}" class="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm" />
            </div>
            <div>
              <label class="text-sm font-medium text-navy-700 block mb-1.5">Business Type</label>
              <select name="business_type" class="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm">
                <option value="manufacturer" ${s.business_type === 'manufacturer' ? 'selected' : ''}>Manufacturer</option>
                <option value="wholesaler" ${s.business_type === 'wholesaler' ? 'selected' : ''}>Wholesaler</option>
              </select>
            </div>
          </div>
          <div class="grid sm:grid-cols-2 gap-4">
            <div>
              <label class="text-sm font-medium text-navy-700 block mb-1.5">Country</label>
              <input name="country" type="text" value="${s.country || ''}" class="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm" />
            </div>
            <div>
              <label class="text-sm font-medium text-navy-700 block mb-1.5">City</label>
              <input name="city" type="text" value="${s.city || ''}" class="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm" />
            </div>
          </div>
          <div class="grid sm:grid-cols-2 gap-4">
            <div>
              <label class="text-sm font-medium text-navy-700 block mb-1.5">Year Established</label>
              <input name="year_established" type="number" value="${s.year_established || ''}" class="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm" />
            </div>
            <div>
              <label class="text-sm font-medium text-navy-700 block mb-1.5">Employees</label>
              <input name="employees_range" type="text" placeholder="e.g. 100-500" value="${s.employees_range || ''}" class="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm" />
            </div>
          </div>
          <div>
            <label class="text-sm font-medium text-navy-700 block mb-1.5">Main Products</label>
            <input name="main_products" type="text" placeholder="e.g. Electronics, Consumer Goods" value="${s.main_products || ''}" class="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm" />
          </div>
          <div>
            <label class="text-sm font-medium text-navy-700 block mb-1.5">Logo URL</label>
            <input name="logo_url" type="text" value="${s.logo_url || ''}" class="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm" />
          </div>
          <div>
            <label class="text-sm font-medium text-navy-700 block mb-1.5">Company Description</label>
            <textarea name="description" rows="4" class="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm">${s.description || ''}</textarea>
          </div>
          <button type="submit" class="bg-brand-500 hover:bg-brand-600 text-white font-semibold px-6 py-3 rounded-lg transition">Save Changes</button>
        </form>`;

      document.getElementById('profile-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const payload = Object.fromEntries(fd.entries());
        if (payload.year_established) payload.year_established = parseInt(payload.year_established);
        try {
          await axios.put('/api/dashboard/supplier', payload);
          GTH.toast('Profile updated!');
        } catch (err) {
          GTH.toast('Failed to update profile', 'error');
        }
      });
    } catch (err) {
      container.innerHTML = '<p class="text-red-400 text-center py-16">Failed to load profile.</p>';
    }
  }
  load();
})();
