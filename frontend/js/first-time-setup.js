console.log('first-time-setup.js loaded');

const rollNumber = new URLSearchParams(window.location.search).get('rollNumber');

if (!rollNumber) {
  alert('❌ Invalid access');
  window.location.href = '/index.html';
}

document.getElementById('rollNumber').value = rollNumber;

const joiningYearInput = document.getElementById('joiningYear');
const endingYearInput = document.getElementById('endingYear');
const yearDisplay = document.getElementById('yearDisplay');

function calculateCurrentYear() {
  const joining = parseInt(joiningYearInput.value);
  const ending = parseInt(endingYearInput.value);

  if (joining && ending && joining < ending) {
    const currentDate = new Date();
    const currentYear = Math.min(ending - joining, currentDate.getFullYear() - joining + 1);
    
    document.getElementById('currentYearText').textContent = `Currently in: Year ${currentYear} (${joining}-${ending})`;
    yearDisplay.style.display = 'block';
  } else {
    yearDisplay.style.display = 'none';
  }
}

joiningYearInput.addEventListener('change', calculateCurrentYear);
joiningYearInput.addEventListener('input', calculateCurrentYear);
endingYearInput.addEventListener('change', calculateCurrentYear);
endingYearInput.addEventListener('input', calculateCurrentYear);

document.getElementById('setupForm').addEventListener('submit', async (e) => {
  e.preventDefault();

  const fullName = document.getElementById('fullName').value.trim();
  const department = document.getElementById('department').value;
  const email = document.getElementById('email').value.trim();
  const phoneNumber = document.getElementById('phoneNumber').value.trim();
  const joiningYear = parseInt(joiningYearInput.value);
  const endingYear = parseInt(endingYearInput.value);
  const password = document.getElementById('password').value;
  const confirmPassword = document.getElementById('confirmPassword').value;

  if (!fullName || !department || !email || !phoneNumber || !joiningYear || !endingYear || !password) {
    showAlert('❌ Please fill all fields', 'error');
    return;
  }

  if (phoneNumber.length !== 10 || isNaN(phoneNumber)) {
    showAlert('❌ Phone number must be 10 digits', 'error');
    return;
  }

  if (password.length < 6) {
    showAlert('❌ Password must be at least 6 characters', 'error');
    return;
  }

  if (password !== confirmPassword) {
    showAlert('❌ Passwords do not match', 'error');
    return;
  }

  if (joiningYear >= endingYear) {
    showAlert('❌ Joining year must be before graduation year', 'error');
    return;
  }

  try {
    document.getElementById('submitBtn').disabled = true;
    document.getElementById('submitBtn').textContent = 'Completing...';

    console.log('Submitting first-time setup...');
    const res = await fetch('/api/auth/first-time-setup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({
        rollNumber,
        fullName,
        department,
        email,
        phoneNumber,
        joiningYear,
        endingYear,
        password
      })
    });

    const data = await res.json();
    console.log('Setup response:', data);

    if (data.success) {
      showAlert('✓ Registration complete! Redirecting to dashboard...', 'success');
      setTimeout(() => {
        window.location.href = '/dashboard.html';
      }, 1500);
    } else {
      showAlert(data.error || 'Registration failed', 'error');
      document.getElementById('submitBtn').disabled = false;
      document.getElementById('submitBtn').textContent = 'Complete Registration & Login';
    }
  } catch (err) {
    console.error('Error:', err);
    showAlert('❌ Network error', 'error');
    document.getElementById('submitBtn').disabled = false;
    document.getElementById('submitBtn').textContent = 'Complete Registration & Login';
  }
});

function showAlert(message, type) {
  const alertBox = document.getElementById('alert');
  alertBox.textContent = message;
  alertBox.className = `alert ${type}`;
  alertBox.style.display = 'block';

  if (type === 'error') {
    setTimeout(() => {
      alertBox.style.display = 'none';
    }, 5000);
  }
}
