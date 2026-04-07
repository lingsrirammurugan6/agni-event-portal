console.log('admin.js loaded');

window.addEventListener('load', checkAuth);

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
    loadResetRequests();  // MAKE SURE THIS IS HERE
    loadUsers();
    setupEventListeners();
  } catch (err) {
    console.error('Auth error:', err);
  }
}

function setupEventListeners() {
  const menuItems = document.querySelectorAll('.menu-item');
  menuItems.forEach(btn => {
    btn.addEventListener('click', function() {
      showSection(this.dataset.section);
    });
  });
  
  const createBtn = document.getElementById('createBtn');
  if (createBtn) {
    createBtn.addEventListener('click', () => {
      document.getElementById('createEventForm').style.display = 'block';
    });
  }
  
  const submitBtn = document.getElementById('submitBtn');
  if (submitBtn) {
    submitBtn.addEventListener('click', handleSubmit);
  }
  
  const cancelBtn = document.getElementById('cancelBtn');
  if (cancelBtn) {
    cancelBtn.addEventListener('click', () => {
      document.getElementById('createEventForm').style.display = 'none';
    });
  }
  
  const logoutBtn = document.getElementById('logoutBtn');
  if (logoutBtn) {
    logoutBtn.addEventListener('click', logout);
  }
}

function showSection(section) {
  document.querySelectorAll('.section').forEach(s => s.classList.remove('active'));
  document.querySelectorAll('.menu-item').forEach(m => m.classList.remove('active'));
  
  const sectionEl = document.getElementById(section);
  if (sectionEl) {
    sectionEl.classList.add('active');
  }
  
  document.querySelector(`[data-section="${section}"]`).classList.add('active');
}

async function handleSubmit() {
  const eventName = document.getElementById('eventName').value.trim();
  const eventDate = document.getElementById('eventDate').value.trim();
  const eventTime = document.getElementById('eventTime').value.trim();
  const venue = document.getElementById('venue').value.trim();
  const description = document.getElementById('description').value.trim();
  
  if (!eventName || !eventDate || !eventTime || !venue) {
    showAlert('Please fill all required fields', 'error');
    return;
  }
  
  try {
    const res = await fetch('/api/events', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ eventName, eventDate, eventTime, venue, description })
    });
    
    const data = await res.json();
    
    if (data.success) {
      showAlert('✓ Event created successfully!', 'success');
      document.getElementById('createEventForm').style.display = 'none';
      document.getElementById('eventName').value = '';
      document.getElementById('eventDate').value = '';
      document.getElementById('eventTime').value = '';
      document.getElementById('venue').value = '';
      document.getElementById('description').value = '';
      
      setTimeout(loadEvents, 500);
    } else {
      showAlert('Error: ' + data.error, 'error');
    }
  } catch (err) {
    console.error('Error creating event:', err);
    showAlert('Network error: ' + err.message, 'error');
  }
}

async function loadEvents() {
  try {
    const res = await fetch('/api/events', { credentials: 'include' });
    const data = await res.json();
    const list = document.getElementById('eventsList');
    if (!data.data || data.data.length === 0) {
      list.innerHTML = '<p>No events yet</p>';
      return;
    }
    let html = '';
    data.data.forEach(event => {
      html += `<div class="event-card"><div class="event-info"><h4>${event.event_name}</h4><p><strong>Date:</strong> ${event.event_date} at ${event.event_time}</p><p><strong>Venue:</strong> ${event.venue}</p>${event.event_description ? `<p><strong>Description:</strong> ${event.event_description}</p>` : ''}</div><div class="event-actions"><button class="btn btn-danger" onclick="deleteEvent(${event.event_id})">Delete</button></div></div>`;
    });
    list.innerHTML = html;
  } catch (err) {
    console.error('Error loading events:', err);
  }
}

async function loadRegistrations() {
  try {
    const res = await fetch('/api/admin/registrations', { credentials: 'include' });
    const data = await res.json();
    const list = document.getElementById('registrationsList');
    if (!data.data || data.data.length === 0) {
      list.innerHTML = '<p>No registrations yet</p>';
      return;
    }
    let html = '<table style="width:100%; border-collapse: collapse;"><tr style="background: #f0f0f0;"><th style="padding:10px; border:1px solid #ddd; text-align:left;">Event</th><th style="padding:10px; border:1px solid #ddd; text-align:left;">Date & Time</th><th style="padding:10px; border:1px solid #ddd; text-align:left;">Student</th><th style="padding:10px; border:1px solid #ddd; text-align:left;">Roll Number</th></tr>';
    data.data.forEach(reg => {
      const eventDateTime = `${reg.event_date} at ${reg.event_time}`;
      html += `<tr style="border-bottom:1px solid #eee;"><td style="padding:10px; border:1px solid #ddd;">${reg.event_name}</td><td style="padding:10px; border:1px solid #ddd;">${eventDateTime}</td><td style="padding:10px; border:1px solid #ddd;">${reg.student_name || 'N/A'}</td><td style="padding:10px; border:1px solid #ddd;">${reg.roll_number || 'Guest'}</td></tr>`;
    });
    html += '</table>';
    list.innerHTML = html;
  } catch (err) {
    console.error('Error loading registrations:', err);
    document.getElementById('registrationsList').innerHTML = '<p>Error loading registrations</p>';
  }
}

async function loadResetRequests() {
  console.log('Loading password reset requests...');
  try {
    const res = await fetch('/api/admin/password-reset-requests', { credentials: 'include' });
    const data = await res.json();
    console.log('Reset requests response:', data);
    
    const list = document.getElementById('resetRequestsList');
    
    if (!data.data || data.data.length === 0) {
      list.innerHTML = '<p>No pending requests</p>';
      return;
    }
    
    let html = '<table style="width:100%; border-collapse: collapse;"><tr style="background: #f0f0f0;"><th style="padding:10px; border:1px solid #ddd; text-align:left;">Student</th><th style="padding:10px; border:1px solid #ddd; text-align:left;">Roll Number</th><th style="padding:10px; border:1px solid #ddd; text-align:left;">Status</th><th style="padding:10px; border:1px solid #ddd; text-align:left;">Requested</th><th style="padding:10px; border:1px solid #ddd; text-align:center;">Action</th></tr>';
    
    data.data.forEach(req => {
      const requestDate = new Date(req.created_at).toLocaleDateString();
      const statusColor = req.status === 'pending' ? '#667eea' : '#51cf66';
      const actionBtn = req.status === 'pending' 
        ? `<button style="background:#51cf66; color:white; border:none; padding:5px 10px; border-radius:3px; cursor:pointer; margin-right:5px; font-weight:600;" onclick="approveReset(${req.request_id})">✓ Approve</button><button style="background:#ff6b6b; color:white; border:none; padding:5px 10px; border-radius:3px; cursor:pointer; font-weight:600;" onclick="rejectReset(${req.request_id})">✗ Reject</button>`
        : '<span style="color:#51cf66; font-weight:600;">✓ Approved</span>';
      
      html += `<tr style="border-bottom:1px solid #eee;"><td style="padding:10px; border:1px solid #ddd;">${req.full_name}</td><td style="padding:10px; border:1px solid #ddd;">${req.roll_number}</td><td style="padding:10px; border:1px solid #ddd;"><span style="background:${statusColor}; color:white; padding:5px 10px; border-radius:3px; font-weight:600;">${req.status}</span></td><td style="padding:10px; border:1px solid #ddd;">${requestDate}</td><td style="padding:10px; border:1px solid #ddd; text-align:center;">${actionBtn}</td></tr>`;
    });
    
    html += '</table>';
    list.innerHTML = html;
  } catch (err) {
    console.error('Error loading reset requests:', err);
    document.getElementById('resetRequestsList').innerHTML = '<p>Error loading requests</p>';
  }
}

async function approveReset(requestId) {
  if (!confirm('Approve this password reset request?')) return;
  try {
    const res = await fetch('/api/admin/approve-password-reset', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ requestId })
    });
    const data = await res.json();
    if (data.success) {
      showAlert('✓ Request approved!', 'success');
      loadResetRequests();
    } else {
      showAlert('Error: ' + data.error, 'error');
    }
  } catch (err) {
    showAlert('Network error', 'error');
  }
}

async function rejectReset(requestId) {
  if (!confirm('Reject this password reset request?')) return;
  try {
    const res = await fetch('/api/admin/reject-password-reset', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ requestId })
    });
    const data = await res.json();
    if (data.success) {
      showAlert('✓ Request rejected.', 'success');
      loadResetRequests();
    } else {
      showAlert('Error: ' + data.error, 'error');
    }
  } catch (err) {
    showAlert('Network error', 'error');
  }
}

async function loadUsers() {
  try {
    const res = await fetch('/api/admin/users', { credentials: 'include' });
    const data = await res.json();
    const list = document.getElementById('usersList');
    if (!data.data || data.data.length === 0) {
      list.innerHTML = '<p>No users</p>';
      return;
    }
    let html = '<table style="width:100%; border-collapse: collapse;"><tr style="background: #f0f0f0;"><th style="padding:10px; border:1px solid #ddd; text-align:left;">Name</th><th style="padding:10px; border:1px solid #ddd; text-align:left;">Roll Number</th><th style="padding:10px; border:1px solid #ddd; text-align:left;">Email</th><th style="padding:10px; border:1px solid #ddd; text-align:left;">Phone</th><th style="padding:10px; border:1px solid #ddd; text-align:left;">Type</th></tr>';
    data.data.forEach(user => {
      const phone = user.phone_number || '-';
      html += `<tr style="border-bottom:1px solid #eee;"><td style="padding:10px; border:1px solid #ddd;">${user.full_name || 'N/A'}</td><td style="padding:10px; border:1px solid #ddd;">${user.roll_number || 'N/A'}</td><td style="padding:10px; border:1px solid #ddd;">${user.email}</td><td style="padding:10px; border:1px solid #ddd;">${phone}</td><td style="padding:10px; border:1px solid #ddd;"><span style="background:${user.user_type === 'admin' ? '#667eea' : '#51cf66'}; color:white; padding:5px 10px; border-radius:3px;">${user.user_type}</span></td></tr>`;
    });
    html += '</table>';
    list.innerHTML = html;
  } catch (err) {
    console.error('Error loading users:', err);
    document.getElementById('usersList').innerHTML = '<p>Error loading users</p>';
  }
}

async function deleteEvent(id) {
  if (!confirm('Delete this event?')) return;
  try {
    const res = await fetch(`/api/events/${id}`, { method: 'DELETE', credentials: 'include' });
    const data = await res.json();
    if (data.success) {
      showAlert('✓ Event deleted!', 'success');
      loadEvents();
    } else {
      showAlert('Error: ' + data.error, 'error');
    }
  } catch (err) {
    showAlert('Network error', 'error');
  }
}

function showAlert(msg, type) {
  const box = document.getElementById('alertBox');
  box.innerHTML = `<div class="alert ${type}">${msg}</div>`;
  if (type === 'success') {
    setTimeout(() => box.innerHTML = '', 3000);
  }
}

async function logout() {
  try {
    await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' });
    window.location.href = '/index.html';
  } catch (err) {
    alert('Error logging out');
  }
}
