(async function () {

  // ✅ PUBLIC PAGES (NO LOGIN REQUIRED)
  const publicPages = [
    '/',
    '/index.html',
    '/first-time-setup.html',
    '/password-reset-status.html'
  ];

  const path = window.location.pathname;

  // 👉 If current page is public → skip auth check
  if (publicPages.includes(path)) {
    return;
  }

  // 🔐 AUTH CHECK FOR PROTECTED PAGES
  try {
    const res = await fetch('/api/auth/check', {
      credentials: 'include'
    });

    const data = await res.json();

    if (!data.loggedIn) {
      window.location.href = '/index.html';
    }

  } catch (err) {
    window.location.href = '/index.html';
  }

})();
