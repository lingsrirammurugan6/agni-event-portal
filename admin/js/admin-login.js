console.log('admin-login.js loaded');

const adminForm = document.getElementById('adminForm');
const alertBox = document.getElementById('alert');

adminForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const email = document.getElementById('adminEmail').value.trim();
  const password = document.getElementById('adminPassword').value;
  
  if (!email || !password) {
    showAlert('Please enter email and password', 'error');
    return;
  }
  
  try {
    console.log('Attempting admin login for:', email);
    const res = await fetch('/api/auth/admin-login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ email, password })
    });
    const data = await res.json();
    console.log('Admin login response:', data);
    
    if (data.success) {
      showAlert('✓ Login successful! Redirecting...', 'success');
      setTimeout(() => window.location.href = '/admin.html', 1000);
    } else {
      showAlert(data.error || 'Login failed', 'error');
    }
  } catch (err) {
    console.error(err);
    showAlert('Network error', 'error');
  }
});

function showAlert(message, type) {
  alertBox.textContent = message;
  alertBox.className = `alert ${type}`;
  alertBox.style.display = 'block';
  
  if (type === 'error') {
    setTimeout(() => {
      alertBox.style.display = 'none';
    }, 5000);
  }
}
