document.getElementById('login-form')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = e.target;
  const fd = new FormData(form);
  const payload = { email: fd.get('email'), password: fd.get('password') };
  const redirect = fd.get('redirect') || '/';
  const errBox = document.getElementById('login-error');
  const btn = form.querySelector('button[type="submit"]');
  const original = btn.innerHTML;
  btn.disabled = true;
  btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';
  errBox.classList.add('hidden');
  try {
    await axios.post('/api/auth/login', payload);
    window.location.href = redirect;
  } catch (err) {
    errBox.textContent = err.response?.data?.error || 'Login failed';
    errBox.classList.remove('hidden');
    btn.disabled = false;
    btn.innerHTML = original;
  }
});

document.getElementById('google-login-btn')?.addEventListener('click', async (e) => {
  const btn = e.currentTarget;
  const redirect = btn.dataset.redirect || '/';
  const errBox = document.getElementById('login-error');
  const original = btn.innerHTML;
  btn.disabled = true;
  btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Signing in...';
  errBox.classList.add('hidden');
  try {
    const { idToken, refreshToken } = await window.GTHFirebase.signInWithGoogle();
    await axios.post('/api/auth/firebase', { idToken, refreshToken });
    window.location.href = redirect;
  } catch (err) {
    errBox.textContent = err.response?.data?.error || err.message || 'Google sign-in failed';
    errBox.classList.remove('hidden');
    btn.disabled = false;
    btn.innerHTML = original;
  }
});
