console.log('profile-setup.js loaded');

const rollNumber = new URLSearchParams(window.location.search).get('rollNumber');

if (!rollNumber) {
  window.location.href = '/index.html';
}

document.getElementById('rollNumber').value = rollNumber;

// Auto-calculate current year when joining and ending years change
const joiningYearInput = document.getElementById('joiningYear');
const endingYearInput = document.getElementById('endingYear');
const yearDisplay = document.getElementById('yearDisplay');
const currentYearText = document.getElementById('currentYearText');

function calculateCurrentYear() {
  const joining = parseInt(joiningYearInput.value);
  const ending = parseInt(endingYearInput.value);

  if (joining && ending && joining < ending) {
    const duration = ending - joining;
    const currentYear = Math.min(duration, Math.floor((new Date().getFullYear() - joining) + 1));
    
    currentYearText.textContent = `Year ${currentYear} (${joining}-${ending})`;
    yearDisplay.style.display = 'block';
  } else {
    yearDisplay.style.display = 'none';
  }
}

joiningYearInput.addEventListener('change', calculateCurrentYear);
endingYearInput.addEventListener('change', calculateCurrentYear);

// Form submission
document.getElementById('profileForm').addEventListener('submit', async (e) => {
  e.preventDefault();

  const fullName = document.getElementById('fullName').value.trim();
  const department = document.getElementById('department').value;
  const email = document.getElementById('email').value.trim();
  const phoneNumber = document.getElementById('phoneNumber').value.trim();
  const joiningYear = parseInt(joiningYearInput.value);
  const endingYear = parseInt(endingYearInput.value);

  // Validation
  if (!fullName || !department || !email || !phoneNumber || !joiningYear || !endingYear) {
    showAlert('Please fill all fields', 'error');
    return;
  }

  if (phoneNumber.length !== 10 || isNaN(phoneNumber)) {
    showAlert('Phone number must be 10 digits', 'error');
    return;
  }

  if (joiningYear >= endingYear) {
    showAlert('Joining year must be before ending year', 'error');
    return;
  }

  try {
    document.getElementById('submitBtn').disabled = true;
    document.getElementById('submitBtn').textContent = 'Saving...';

    const res = await fetch('/api/student/complete-profile', {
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
        endingYear
      })
    });

    const data = await res.json();

    if (data.success) {
      showAlert('✓ Profile completed successfully!', 'success');
      setTimeout(() => {
        window.location.href = '/dashboard.html';
      }, 1500);
    } else {
      showAlert(data.error || 'Failed to complete profile', 'error');
      document.getElementById('submitBtn').disabled = false;
      document.getElementById('submitBtn').textContent = 'Complete Profile & Continue';
    }
  } catch (err) {
    console.error('Error:', err);
    showAlert('Network error', 'error');
    document.getElementById('submitBtn').disabled = false;
    document.getElementById('submitBtn').textContent = 'Complete Profile & Continue';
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
