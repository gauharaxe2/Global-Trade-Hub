document.getElementById('contact-supplier-page-btn')?.addEventListener('click', (e) => {
  const btn = e.currentTarget;
  GTH.openContactModal({
    supplierId: parseInt(btn.dataset.supplierId),
    supplierName: btn.dataset.supplierName
  });
});
