console.log('landing.js loaded');

let allEvents = [];
let selectedEventId = '';

// Load events
async function loadEvents() {
  try {
    const res = await fetch('/api/events');
    const data = await res.json();
    
    if (data.data) {
      allEvents = data.data;
      displayEvents(allEvents);
    }
  } catch (err) {
    console.error('Error:', err);
  }
}

// Display events
function displayEvents(events) {
  const eventsList = document.getElementById('eventsList');
  
  if (!events || events.length === 0) {
    eventsList.innerHTML = '<p style="grid-column: 1/-1; text-align: center;">No events available</p>';
    return;
  }
  
  let html = '';
  events.forEach(event => {
    html += `
      <div class="event-card">
        <h3>${event.event_name}</h3>
        <p><strong>📍 Venue:</strong> ${event.venue}</p>
        <div class="date">📅 ${event.event_date} at ${event.event_time}</div>
        ${event.event_description ? `<p>${event.event_description}</p>` : ''}
        <button class="register-btn" onclick="selectEventAndRegister(${event.event_id})">Register</button>
      </div>
    `;
  });
  
  eventsList.innerHTML = html;
}

// Search functionality
document.getElementById('searchInput')?.addEventListener('keyup', (e) => {
  const searchTerm = e.target.value.toLowerCase();
  const filtered = allEvents.filter(event => 
    event.event_name.toLowerCase().includes(searchTerm)
  );
  displayEvents(filtered);
});

// Select event and open login modal
function selectEventAndRegister(eventId) {
  selectedEventId = eventId;
  openLoginModal();
}

// Open login modal
function openLoginModal() {
  document.getElementById('loginModal').style.display = 'flex';
}

// Close modal
function closeModal() {
  document.getElementById('loginModal').style.display = 'none';
  document.getElementById('studentLoginForm').reset();
}

// Student login form
document.getElementById('studentLoginForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  
  const rollNumber = document.getElementById('studentRollNumber').value.trim();
  const password = document.getElementById('studentPassword').value;
  
  if (!rollNumber || !password) {
    showAlert('Please enter credentials', 'error');
    return;
  }

  try {
    // Just redirect to student portal
    // Student login happens in student portal
    window.location.href = 'https://student.agniclg.hostwdsri.in/';
  } catch (err) {
    console.error('Error:', err);
    showAlert('Network error', 'error');
  }
});

// Show alert
function showAlert(message, type) {
  const alert = document.getElementById('alert');
  alert.textContent = message;
  alert.className = `alert ${type}`;
  alert.style.display = 'block';
  
  if (type === 'error') {
    setTimeout(() => alert.style.display = 'none', 5000);
  }
}

// Close modal on backdrop click
document.addEventListener('DOMContentLoaded', () => {
  const modal = document.getElementById('loginModal');
  if (modal) {
    modal.addEventListener('click', (e) => {
      if (e.target === modal) closeModal();
    });
  }
  loadEvents();
});
