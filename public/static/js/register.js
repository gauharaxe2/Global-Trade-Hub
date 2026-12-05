document.querySelectorAll('.role-card').forEach((card) => {
  card.addEventListener('click', () => {
    document.querySelectorAll('.role-card').forEach((c) => {
      c.classList.remove('border-brand-500', 'bg-brand-50');
      c.classList.add('border-gray-200');
      c.querySelector('i').classList.remove('text-brand-500');
      c.querySelector('i').classList.add('text-gray-400');
      c.querySelector('p').classList.remove('text-brand-600');
      c.querySelector('p').classList.add('text-navy-600');
    });
    card.classList.add('border-brand-500', 'bg-brand-50');
    card.classList.remove('border-gray-200');
    card.querySelector('i').classList.add('text-brand-500');
    card.querySelector('i').classList.remove('text-gray-400');
    card.querySelector('p').classList.add('text-brand-600');
    card.querySelector('p').classList.remove('text-navy-600');
    document.getElementById('role-input').value = card.dataset.role;
  });
});

document.getElementById('register-form')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = e.target;
  const fd = new FormData(form);
  const payload = Object.fromEntries(fd.entries());
  const errBox = document.getElementById('register-error');
  const btn = form.querySelector('button[type="submit"]');
  const original = btn.innerHTML;
  btn.disabled = true;
  btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';
  errBox.classList.add('hidden');
  try {
    await axios.post('/api/auth/register', payload);
    window.location.href = '/dashboard';
  } catch (err) {
    errBox.textContent = err.response?.data?.error || 'Registration failed';
    errBox.classList.remove('hidden');
    btn.disabled = false;
    btn.innerHTML = original;
  }
});

document.getElementById('google-register-btn')?.addEventListener('click', async (e) => {
  const btn = e.currentTarget;
  const role = document.getElementById('role-input')?.value || 'buyer';
  const errBox = document.getElementById('register-error');
  const original = btn.innerHTML;
  btn.disabled = true;
  btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Signing in...';
  errBox.classList.add('hidden');
  try {
    const form = document.getElementById('register-form');
    const company_name = form?.querySelector('[name="company_name"]')?.value?.trim() || undefined;
    const country = form?.querySelector('[name="country"]')?.value?.trim() || undefined;
    const phone = form?.querySelector('[name="phone"]')?.value?.trim() || undefined;
    const { idToken, refreshToken } = await window.GTHFirebase.signInWithGoogle(role);
    await axios.post('/api/auth/firebase', { idToken, refreshToken, role, company_name, country, phone });
    window.location.href = '/dashboard';
  } catch (err) {
    errBox.textContent = err.response?.data?.error || err.message || 'Google sign-in failed';
    errBox.classList.remove('hidden');
    btn.disabled = false;
    btn.innerHTML = original;
  }
});
