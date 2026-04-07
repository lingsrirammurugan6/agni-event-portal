console.log('dashboard.js loaded');

let allEvents = [];
let myEvents = [];

function openTab(e, tabName) {
  e.preventDefault();
  
  const tabs = document.querySelectorAll('.tab-content');
  tabs.forEach(tab => tab.classList.remove('active'));

  const navItems = document.querySelectorAll('.nav-item');
  navItems.forEach(item => item.classList.remove('active'));

  const selectedTab = document.getElementById(tabName + '-tab');
  if (selectedTab) {
    selectedTab.classList.add('active');
  }

  const navItem = e.target.closest('.nav-item');
  if (navItem) {
    navItem.classList.add('active');
  }

  const titles = {
    'events': '📅 All Events',
    'my-events': '✓ My Events',
    'profile': '👤 My Profile'
  };
  document.getElementById('pageTitle').textContent = titles[tabName] || 'Dashboard';

  if (tabName === 'events') {
    loadAllEvents();
  } else if (tabName === 'my-events') {
    loadMyEvents();
  } else if (tabName === 'profile') {
    loadProfile();
  }
}

// Load all events
async function loadAllEvents() {
  try {
    const res = await fetch('/api/events');
    const data = await res.json();

    allEvents = data.data || [];
    displayAllEvents(allEvents);

    // Setup search
    document.getElementById('eventsSearch').oninput = (e) => {
      const term = e.target.value.toLowerCase();
      const filtered = allEvents.filter(evt => 
        evt.event_name.toLowerCase().includes(term)
      );
      displayAllEvents(filtered);
    };
  } catch (err) {
    console.error('Error:', err);
    document.getElementById('events-container').innerHTML = '<p style="color:red;">Error loading events</p>';
  }
}

function displayAllEvents(events) {
  const container = document.getElementById('events-container');

  if (!events || events.length === 0) {
    container.innerHTML = '<p style="grid-column: 1/-1; text-align: center;">No events found</p>';
    return;
  }

  let html = '';
  events.forEach(event => {
    html += `
      <div class="event-card">
        <h3>${event.event_name}</h3>
        <p><strong>📍:</strong> ${event.venue}</p>
        <div class="date">📅 ${event.event_date} at ${event.event_time}</div>
        ${event.event_description ? `<p>${event.event_description}</p>` : ''}
        <button class="btn-register" onclick="registerEvent(${event.event_id})">Register</button>
      </div>
    `;
  });

  container.innerHTML = html;
}

async function registerEvent(eventId) {
  try {
    const res = await fetch('/api/registrations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ eventId })
    });

    const data = await res.json();

    if (data.success) {
      showAlert('✓ Registered successfully!', 'success');
      loadAllEvents();
      loadMyEvents();
    } else {
      showAlert('❌ ' + (data.error || 'Registration failed'), 'error');
    }
  } catch (err) {
    showAlert('Network error', 'error');
  }
}

// Load my events
async function loadMyEvents() {
  try {
    const res = await fetch('/api/registrations/my', { credentials: 'include' });
    const data = await res.json();

    if (!data.success) {
      document.getElementById('my-events-container').innerHTML = '<p style="color:red;">Error loading</p>';
      return;
    }

    myEvents = data.data || [];
    displayMyEvents(myEvents);

    // Setup search
    document.getElementById('myEventsSearch').oninput = (e) => {
      const term = e.target.value.toLowerCase();
      const filtered = myEvents.filter(evt => 
        evt.event_name.toLowerCase().includes(term)
      );
      displayMyEvents(filtered);
    };
  } catch (err) {
    console.error('Error:', err);
    document.getElementById('my-events-container').innerHTML = '<p style="color:red;">Error loading</p>';
  }
}

function displayMyEvents(events) {
  const container = document.getElementById('my-events-container');

  if (!events || events.length === 0) {
    container.innerHTML = '<p style="grid-column: 1/-1; text-align: center;">Not registered for any events</p>';
    return;
  }

  let html = '';
  events.forEach(event => {
    html += `
      <div class="event-card">
        <h3>${event.event_name}</h3>
        <p><strong>📍:</strong> ${event.venue}</p>
        <div class="date">📅 ${event.event_date} at ${event.event_time}</div>
        <p><small>Registered on: ${new Date(event.registered_at).toLocaleDateString()}</small></p>
        <button class="btn-unregister" onclick="unregisterEvent(${event.event_id})">❌ Unregister</button>
      </div>
    `;
  });

  container.innerHTML = html;
}

async function unregisterEvent(eventId) {
  if (!confirm('Are you sure you want to unregister?')) return;

  try {
    const res = await fetch(`/api/registrations/${eventId}`, {
      method: 'DELETE',
      credentials: 'include'
    });

    const data = await res.json();

    if (data.success) {
      showAlert('✓ Unregistered successfully', 'success');
      loadMyEvents();
      loadAllEvents();
    } else {
      showAlert('❌ ' + (data.error || 'Failed'), 'error');
    }
  } catch (err) {
    showAlert('Network error', 'error');
  }
}

// Load profile
async function loadProfile() {
  try {
    const res = await fetch('/api/student/profile', { credentials: 'include' });
    const data = await res.json();

    if (data.success) {
      const profile = data.data;
      document.getElementById('profile-content').innerHTML = `
        <p><strong>Roll Number:</strong> ${profile.roll_number}</p>
        <p><strong>Name:</strong> ${profile.full_name}</p>
        <p><strong>Email:</strong> ${profile.email}</p>
        <p><strong>Department:</strong> ${profile.department || '-'}</p>
        <p><strong>Joined:</strong> ${new Date(profile.created_at).toLocaleDateString()}</p>
      `;
    } else {
      document.getElementById('profile-content').innerHTML = '<p style="color:red;">Error loading profile</p>';
    }
  } catch (err) {
    document.getElementById('profile-content').innerHTML = '<p style="color:red;">Error loading profile</p>';
  }
}

function logout() {
  if (confirm('Logout?')) {
    fetch('/api/auth/logout', { method: 'POST', credentials: 'include' })
      .then(() => window.location.href = '/index.html');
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
  loadAllEvents();
});
