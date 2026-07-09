(function () {
  const table = document.getElementById('products-table');
  const modal = document.getElementById('product-modal');
  const form = document.getElementById('product-form');
  const modalTitle = document.getElementById('modal-title');
  const catSelect = document.getElementById('modal-category-select');

  let categoriesLoaded = false;

  async function loadCategories() {
    if (categoriesLoaded) return;
    try {
      const res = await axios.get('/api/categories');
      catSelect.innerHTML = '<option value="">Select category</option>' +
        res.data.flat.map((c) => `<option value="${c.id}">${c.parent_id ? '— ' : ''}${c.name}</option>`).join('');
      categoriesLoaded = true;
    } catch (e) {}
  }

  function statusBadge(status) {
    const colors = { active: 'bg-emerald-50 text-emerald-600', draft: 'bg-gray-100 text-gray-500', archived: 'bg-red-50 text-red-500' };
    return `<span class="text-xs px-2 py-1 rounded-full capitalize ${colors[status] || ''}">${status}</span>`;
  }

  function productRow(p) {
    const img = p.main_image || `https://placehold.co/60x60/eef2f9/2f5faa?text=${encodeURIComponent((p.title||'P').substring(0,5))}`;
    return `
    <tr class="border-b border-gray-50 last:border-0 hover:bg-gray-50/50">
      <td class="py-3 px-4">
        <div class="flex items-center gap-3">
          <img src="${img}" class="w-10 h-10 rounded-lg object-cover" onerror="this.src='https://placehold.co/60x60'"/>
          <a href="/products/${p.slug}" target="_blank" class="text-sm font-medium text-navy-800 hover:text-brand-500 line-clamp-1 max-w-xs">${p.title}</a>
        </div>
      </td>
      <td class="py-3 px-4 text-sm text-navy-700">$${Number(p.price_min).toFixed(2)}${p.price_max && p.price_max > p.price_min ? '-$'+Number(p.price_max).toFixed(2) : ''}</td>
      <td class="py-3 px-4 text-sm text-gray-500">${p.views}</td>
      <td class="py-3 px-4 text-sm text-gray-500">${p.total_orders}</td>
      <td class="py-3 px-4">${statusBadge(p.status)}</td>
      <td class="py-3 px-4 text-right">
        <button data-edit-id="${p.id}" class="text-navy-500 hover:text-brand-500 mr-3"><i class="fas fa-pen"></i></button>
        <button data-delete-id="${p.id}" class="text-navy-500 hover:text-red-500"><i class="fas fa-trash"></i></button>
      </td>
    </tr>`;
  }

  let productsCache = [];

  async function loadProducts() {
    table.innerHTML = '<div class="p-8"><div class="skeleton h-40 rounded-lg"></div></div>';
    try {
      const res = await axios.get('/api/dashboard/products');
      productsCache = res.data.products;
      if (!productsCache.length) {
        table.innerHTML = `<div class="text-center py-16 text-gray-400"><i class="fas fa-boxes-stacked text-4xl mb-3"></i><p>No products yet. Click "Add Product" to get started.</p></div>`;
        return;
      }
      table.innerHTML = `
        <table class="w-full">
          <thead class="bg-gray-50 text-left text-xs text-gray-500">
            <tr><th class="py-3 px-4 font-medium">Product</th><th class="py-3 px-4 font-medium">Price</th><th class="py-3 px-4 font-medium">Views</th><th class="py-3 px-4 font-medium">Orders</th><th class="py-3 px-4 font-medium">Status</th><th class="py-3 px-4 font-medium text-right">Actions</th></tr>
          </thead>
          <tbody>${productsCache.map(productRow).join('')}</tbody>
        </table>`;

      table.querySelectorAll('[data-edit-id]').forEach((btn) => btn.addEventListener('click', () => openEditModal(parseInt(btn.dataset.editId))));
      table.querySelectorAll('[data-delete-id]').forEach((btn) => btn.addEventListener('click', () => deleteProduct(parseInt(btn.dataset.deleteId))));
    } catch (err) {
      table.innerHTML = '<p class="text-red-400 text-center py-16">Failed to load products.</p>';
    }
  }

  async function deleteProduct(id) {
    if (!confirm('Are you sure you want to delete this product?')) return;
    try {
      await axios.delete(`/api/products/${id}`);
      GTH.toast('Product deleted', 'info');
      loadProducts();
    } catch (err) {
      GTH.toast('Failed to delete product', 'error');
    }
  }

  function openModal() {
    modal.classList.remove('hidden');
  }
  function closeModal() {
    modal.classList.add('hidden');
    form.reset();
    form.querySelector('[name="id"]').value = '';
    modalTitle.textContent = 'Add New Product';
  }

  async function openNewModal() {
    await loadCategories();
    closeModal();
    openModal();
  }

  async function openEditModal(id) {
    await loadCategories();
    const p = productsCache.find((x) => x.id === id);
    if (!p) return;
    form.querySelector('[name="id"]').value = p.id;
    form.querySelector('[name="title"]').value = p.title;
    form.querySelector('[name="main_image"]').value = p.main_image || '';
    form.querySelector('[name="price_min"]').value = p.price_min;
    form.querySelector('[name="price_max"]').value = p.price_max || '';
    modalTitle.textContent = 'Edit Product';
    openModal();
  }

  document.getElementById('new-product-btn')?.addEventListener('click', openNewModal);
  document.getElementById('close-modal-btn')?.addEventListener('click', closeModal);
  document.getElementById('cancel-modal-btn')?.addEventListener('click', closeModal);

  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    const id = fd.get('id');
    const payload = {
      title: fd.get('title'),
      category_id: fd.get('category_id') ? parseInt(fd.get('category_id')) : null,
      main_image: fd.get('main_image'),
      description: fd.get('description'),
      price_min: parseFloat(fd.get('price_min')),
      price_max: fd.get('price_max') ? parseFloat(fd.get('price_max')) : null,
      unit: fd.get('unit') || 'piece',
      min_order_qty: parseInt(fd.get('min_order_qty')) || 1,
      origin_country: fd.get('origin_country'),
      supply_ability: fd.get('supply_ability'),
      dropship_available: fd.get('dropship_available') ? 1 : 0
    };
    const btn = form.querySelector('button[type="submit"]');
    const original = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';
    try {
      if (id) {
        await axios.put(`/api/products/${id}`, payload);
        GTH.toast('Product updated!');
      } else {
        await axios.post('/api/products', payload);
        GTH.toast('Product created!');
      }
      closeModal();
      loadProducts();
    } catch (err) {
      GTH.toast(err.response?.data?.error || 'Failed to save product', 'error');
    } finally {
      btn.disabled = false;
      btn.innerHTML = original;
    }
  });

  loadProducts();
})();
