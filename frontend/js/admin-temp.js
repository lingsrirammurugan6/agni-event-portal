async function checkAuth() {
  console.log('Checking auth...');
  try {
    const res = await fetch('/api/auth/check', {
      credentials: 'include'
    });
    const data = await res.json();
    console.log('Auth result:', data);
    
    if (!data.loggedIn || data.userType !== 'admin') {
      window.location.href = '/index.html';
      return;
    }
    
    loadEvents();
    loadRegistrations();
    loadResetRequests();
    loadUsers();
    setupEventListeners();
  } catch (err) {
    console.error('Auth error:', err);
  }
}
