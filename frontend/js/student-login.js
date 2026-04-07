console.log('student-login.js loaded');

const studentForm = document.getElementById('studentForm');
const newUserForm = document.getElementById('newUserForm');
const alertBox = document.getElementById('alert');
const newUserBtn = document.getElementById('newUserBtn');
const newUserModal = document.getElementById('newUserModal');

// ===== LOGIN WITH ROLL NUMBER & PASSWORD =====
studentForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  
  const rollNumber = document.getElementById('rollNumber').value.trim();
  const password = document.getElementById('studentPassword').value;
  
  if (!rollNumber || !password) {
    showAlert('Please enter roll number and password', 'error');
    return;
  }

  try {
    console.log('Attempting login for:', rollNumber);
    
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ rollNumber, password })
    });
    
    const data = await res.json();
    console.log('Login response:', data);
    
    if (data.success) {
      showAlert('✓ Login successful! Redirecting...', 'success');
      setTimeout(() => window.location.href = '/dashboard.html', 1000);
    } else {
      showAlert(data.error || 'Login failed', 'error');
    }
  } catch (err) {
    console.error('Login error:', err);
    showAlert('❌ Network error', 'error');
  }
});

// ===== NEW USER BUTTON - OPEN MODAL =====
newUserBtn.addEventListener('click', (e) => {
  e.preventDefault();
  console.log('New user button clicked, opening modal');
  newUserModal.style.display = 'flex';
});

// ===== CLOSE NEW USER MODAL =====
function closeNewUserModal() {
  console.log('Closing new user modal');
  newUserModal.style.display = 'none';
  document.getElementById('newUserRollNumber').value = '';
}

// ===== NEW USER FORM - VERIFY ROLL NUMBER =====
newUserForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  
  const rollNumber = document.getElementById('newUserRollNumber').value.trim();
  
  if (!rollNumber) {
    showAlert('Please enter your roll number', 'error');
    return;
  }

  try {
    console.log('Verifying roll number:', rollNumber);
    
    // Check if user exists
    const checkRes = await fetch('/api/auth/check-user', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rollNumber })
    });
    
    const checkData = await checkRes.json();
    console.log('Verification response:', checkData);

    if (!checkData.exists) {
      showAlert('❌ Roll number not found in system', 'error');
      return;
    }

    if (checkData.hasPassword) {
      showAlert('❌ This roll number already has a password. Please login instead.', 'error');
      return;
    }

    // Roll number verified, redirect to setup
    console.log('✓ Roll number verified, redirecting to setup');
    closeNewUserModal();
    showAlert('✓ Roll number verified! Redirecting to registration...', 'success');
    
    setTimeout(() => {
      window.location.href = `/first-time-setup.html?rollNumber=${rollNumber}`;
    }, 1500);
    
  } catch (err) {
    console.error('Verification error:', err);
    showAlert('❌ Network error', 'error');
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

// Close modal when clicking outside
window.onclick = function(event) {
  const modal = document.getElementById('newUserModal');
  if (event.target == modal) {
    closeNewUserModal();
  }
}
