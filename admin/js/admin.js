console.log('admin.js loaded');

// CHECK SESSION ON LOAD
async function checkAdminSession() {
  try {
    const res = await fetch('/api/admin/users', { credentials: 'include' });
    if (res.status === 403) {
      document.getElementById('loginPage').style.display = 'flex';
      document.getElementById('dashboardPage').classList.remove('show');
      return false;
    }
    document.getElementById('loginPage').style.display = 'none';
    document.getElementById('dashboardPage').classList.add('show');
    loadEvents();
    return true;
  } catch (err) {
    console.error('Session check error:', err);
    return false;
  }
}

// LOGIN HANDLER
document.getElementById('adminLoginForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const email = document.getElementById('adminEmail').value;
  const password = document.getElementById('adminPassword').value;

  try {
    const res = await fetch('/api/auth/admin-login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ email, password })
    });

    const data = await res.json();

    if (data.success) {
      showLoginAlert('✓ Login successful!', 'success');
      setTimeout(() => {
        document.getElementById('loginPage').style.display = 'none';
        document.getElementById('dashboardPage').classList.add('show');
        loadEvents();
      }, 1000);
    } else {
      showLoginAlert('❌ ' + (data.error || 'Login failed'), 'error');
    }
  } catch (err) {
    showLoginAlert('❌ Network error', 'error');
  }
});

function showLoginAlert(msg, type) {
  const alert = document.getElementById('loginAlert');
  alert.textContent = msg;
  alert.className = 'login-alert ' + type;
  alert.style.display = 'block';
  if (type === 'error') setTimeout(() => alert.style.display = 'none', 5000);
}

// TAB SWITCHING
function openTab(e, tabName) {
  e.preventDefault();
  document.querySelectorAll('.tab-content').forEach(t => t.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));

  const tab = document.getElementById(tabName + '-tab');
  if (tab) tab.classList.add('active');

  e.target.closest('.nav-item')?.classList.add('active');

  const titles = {
    'events': '📅 Events',
    'registrations': '📝 Registrations',
    'password-resets': '🔐 Password Resets',
    'users': '👥 Users'
  };
  document.getElementById('pageTitle').textContent = titles[tabName] || 'Admin';

  if (tabName === 'events') loadEvents();
  else if (tabName === 'registrations') loadRegistrations();
  else if (tabName === 'password-resets') loadPasswordResets();
  else if (tabName === 'users') loadUsers();
}

// ===== EVENTS =====
let allEvents = [];

async function loadEvents() {
  try {
    const res = await fetch('/api/events');
    const data = await res.json();
    allEvents = data.data || [];
    displayEvents(allEvents);

    document.getElementById('eventsSearch').oninput = (e) => {
      const term = e.target.value.toLowerCase();
      const filtered = allEvents.filter(e => e.event_name.toLowerCase().includes(term));
      displayEvents(filtered);
    };
  } catch (err) {
    document.getElementById('events-container').innerHTML = '<p style="color:red;">Error loading events</p>';
  }
}

function displayEvents(events) {
  const container = document.getElementById('events-container');
  if (!events || events.length === 0) {
    container.innerHTML = '<p style="text-align:center;">No events</p>';
    return;
  }

  let html = '';
  events.forEach(e => {
    html += `
      <div class="event-card">
        <h3>${e.event_name}</h3>
        <p><strong>📍:</strong> ${e.venue}</p>
        <p><strong>📅:</strong> ${e.event_date} at ${e.event_time}</p>
        ${e.event_description ? `<p>${e.event_description}</p>` : ''}
        <button class="btn-danger" onclick="deleteEvent(${e.event_id})">Delete</button>
      </div>
    `;
  });
  container.innerHTML = html;
}

function openCreateEventForm() {
  document.getElementById('createEventForm').style.display = 'flex';
}

function closeCreateEventForm() {
  document.getElementById('createEventForm').style.display = 'none';
}

async function createEvent(e) {
  e.preventDefault();
  const name = document.getElementById('eventName').value;
  const date = document.getElementById('eventDate').value;
  const time = document.getElementById('eventTime').value;
  const venue = document.getElementById('eventVenue').value;
  const desc = document.getElementById('eventDescription').value;

  try {
    const res = await fetch('/api/events', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({
        event_name: name, event_date: date, event_time: time,
        venue, event_description: desc
      })
    });

    const data = await res.json();
    if (data.success) {
      showAlert('✓ Event created!', 'success');
      closeCreateEventForm();
      document.getElementById('eventForm').reset();
      loadEvents();
    } else {
      showAlert('❌ ' + (data.error || 'Failed'), 'error');
    }
  } catch (err) {
    showAlert('❌ Error', 'error');
  }
}

async function deleteEvent(id) {
  if (!confirm('Delete event?')) return;

  try {
    const res = await fetch(`/api/events/${id}`, { method: 'DELETE', credentials: 'include' });
    const data = await res.json();
    if (data.success) {
      showAlert('✓ Deleted!', 'success');
      loadEvents();
    } else {
      showAlert('❌ Failed', 'error');
    }
  } catch (err) {
    showAlert('❌ Error', 'error');
  }
}

// ===== REGISTRATIONS =====
let allRegs = [];

async function loadRegistrations() {
  try {
    const res = await fetch('/api/admin/registrations', { credentials: 'include' });
    const data = await res.json();
    allRegs = data.data || [];
    displayRegistrations(allRegs);

    document.getElementById('regsSearch').oninput = (e) => {
      const term = e.target.value.toLowerCase();
      const filtered = allRegs.filter(r => 
        (r.roll_number + r.full_name + r.event_name).toLowerCase().includes(term)
      );
      displayRegistrations(filtered);
    };
  } catch (err) {
    document.getElementById('registrations-tbody').innerHTML = '<tr><td colspan="5" style="color:red;">Error</td></tr>';
  }
}

function displayRegistrations(regs) {
  const tbody = document.getElementById('registrations-tbody');
  if (!regs || regs.length === 0) {
    tbody.innerHTML = '<tr><td colspan="5">No registrations</td></tr>';
    return;
  }

  let html = '';
  regs.forEach(r => {
    html += `
      <tr>
        <td>${r.serial_number || '-'}</td>
        <td>${r.roll_number || r.full_name}</td>
        <td>${r.event_name || '-'}</td>
        <td>${r.user_type}</td>
        <td>${new Date(r.registered_at).toLocaleDateString()}</td>
      </tr>
    `;
  });
  tbody.innerHTML = html;
}

// ===== PASSWORD RESETS =====
async function loadPasswordResets() {
  try {
    const res = await fetch('/api/admin/password-reset-requests', { credentials: 'include' });
    const data = await res.json();
    
    if (!data.data || data.data.length === 0) {
      document.getElementById('resets-container').innerHTML = '<p>No reset requests</p>';
      return;
    }

    let html = '';
    data.data.forEach(req => {
      const isPending = req.status === 'pending';
      html += `
        <div class="request-card">
          <h3>${req.roll_number}</h3>
          <p>Status: <strong>${isPending ? '⏳ Pending' : '✓ Approved'}</strong></p>
          <p>Requested: ${new Date(req.requested_at).toLocaleString()}</p>
          ${isPending ? `
            <button onclick="approveReset(${req.reset_id})">✓ Approve</button>
            <button onclick="rejectReset(${req.reset_id})">✗ Reject</button>
          ` : ''}
        </div>
      `;
    });
    document.getElementById('resets-container').innerHTML = html;
  } catch (err) {
    document.getElementById('resets-container').innerHTML = '<p style="color:red;">Error loading</p>';
  }
}

async function approveReset(id) {
  try {
    const res = await fetch('/api/admin/approve-password-reset', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ reset_id: id })
    });

    const data = await res.json();
    if (data.success) {
      showAlert('✓ Approved!', 'success');
      loadPasswordResets();
    } else {
      showAlert('❌ Failed', 'error');
    }
  } catch (err) {
    showAlert('❌ Error', 'error');
  }
}

async function rejectReset(id) {
  if (!confirm('Reject?')) return;

  try {
    const res = await fetch('/api/admin/reject-password-reset', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ reset_id: id })
    });

    const data = await res.json();
    if (data.success) {
      showAlert('✓ Rejected!', 'success');
      loadPasswordResets();
    } else {
      showAlert('❌ Failed', 'error');
    }
  } catch (err) {
    showAlert('❌ Error', 'error');
  }
}

// ===== USERS =====
let allUsers = [];

async function loadUsers() {
  try {
    const res = await fetch('/api/admin/users', { credentials: 'include' });
    const data = await res.json();
    allUsers = data.data || [];
    displayUsers(allUsers);

    document.getElementById('usersSearch').oninput = (e) => {
      const term = e.target.value.toLowerCase();
      const filtered = allUsers.filter(u => 
        (u.roll_number + u.full_name + u.department).toLowerCase().includes(term)
      );
      displayUsers(filtered);
    };
  } catch (err) {
    document.getElementById('users-tbody').innerHTML = '<tr><td colspan="5" style="color:red;">Error</td></tr>';
  }
}

function displayUsers(users) {
  const tbody = document.getElementById('users-tbody');
  if (!users || users.length === 0) {
    tbody.innerHTML = '<tr><td colspan="5">No users</td></tr>';
    return;
  }

  let html = '';
  users.forEach(u => {
    html += `
      <tr>
        <td>${u.serial_number || '-'}</td>
        <td>${u.roll_number || '-'}</td>
        <td>${u.full_name || '-'}</td>
        <td>${u.user_type === 'admin' ? '👨‍💼' : '👨‍🎓'}</td>
        <td>${u.department || '-'}</td>
      </tr>
    `;
  });
  tbody.innerHTML = html;
}

// ===== UTILS =====
function logout() {
  if (confirm('Logout?')) {
    fetch('/api/auth/logout', { method: 'POST', credentials: 'include' })
      .then(() => {
        document.getElementById('dashboardPage').classList.remove('show');
        document.getElementById('loginPage').style.display = 'flex';
        document.getElementById('adminEmail').value = '';
        document.getElementById('adminPassword').value = '';
      });
  }
}

function showAlert(msg, type) {
  const alert = document.getElementById('alert');
  alert.textContent = msg;
  alert.className = type;
  alert.style.display = 'block';
  setTimeout(() => alert.style.display = 'none', 3000);
}

window.addEventListener('load', () => {
  checkAdminSession();
});
