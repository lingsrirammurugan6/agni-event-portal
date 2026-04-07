console.log('password-reset-status.js loaded');

const requestForm = document.getElementById('requestForm');
const resetPasswordForm = document.getElementById('resetPasswordForm');
const alertBox = document.getElementById('alert');
let currentResetToken = '';
let currentRollNumber = '';

// ===== SUBMIT RESET REQUEST =====
requestForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  
  const rollNumber = document.getElementById('rollNumber').value.trim();
  currentRollNumber = rollNumber;
  
  if (!rollNumber) {
    showAlert('Please enter roll number', 'error');
    return;
  }

  try {
    console.log('Submitting reset request for:', rollNumber);
    
    const res = await fetch('/api/auth/request-password-reset', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rollNumber })
    });
    
    const data = await res.json();
    console.log('Request response:', data);

    if (data.success) {
      showAlert('✓ Reset request submitted to admin!', 'success');
      checkStatus();
    } else {
      showAlert(data.error || 'Failed to submit request', 'error');
    }
  } catch (err) {
    console.error('Request error:', err);
    showAlert('❌ Network error', 'error');
  }
});

// ===== CHECK STATUS =====
async function checkStatus() {
  const rollNumber = document.getElementById('rollNumber').value.trim();
  
  if (!rollNumber) {
    showAlert('Please enter roll number', 'error');
    return;
  }

  currentRollNumber = rollNumber;

  try {
    console.log('Checking reset status for:', rollNumber);
    
    const res = await fetch(`/api/auth/check-reset-status/${rollNumber}`);
    const data = await res.json();
    console.log('Status response:', data);

    const statusMessage = document.getElementById('statusMessage');
    const statusText = document.getElementById('statusText');
    const statusBadge = document.getElementById('statusBadge');

    if (!data.success || data.status === 'not_found') {
      statusText.textContent = '❌ No password reset request found. Click "Submit Request" first.';
      statusBadge.textContent = 'No Request';
      statusBadge.className = 'status-badge badge-pending';
      statusMessage.className = 'status-message';
      statusMessage.style.display = 'block';
      resetPasswordForm.classList.remove('show');
      return;
    }

    if (data.status === 'pending') {
      statusText.textContent = '⏳ Your password reset request is pending admin approval. Please wait and check back later.';
      statusBadge.textContent = 'Pending';
      statusBadge.className = 'status-badge badge-pending';
      statusMessage.className = 'status-message pending';
      statusMessage.style.display = 'block';
      resetPasswordForm.classList.remove('show');
      return;
    }

    if (data.status === 'approved') {
      currentResetToken = data.resetToken;
      statusText.textContent = '✓ Your request has been approved! You can now reset your password.';
      statusBadge.textContent = 'Approved';
      statusBadge.className = 'status-badge badge-approved';
      statusMessage.className = 'status-message approved';
      statusMessage.style.display = 'block';
      resetPasswordForm.classList.add('show');
      return;
    }

  } catch (err) {
    console.error('Status check error:', err);
    showAlert('❌ Network error', 'error');
  }
}

// ===== RESET PASSWORD =====
resetPasswordForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  
  const newPassword = document.getElementById('newPassword').value;
  const confirmPassword = document.getElementById('confirmPassword').value;

  if (!newPassword || !confirmPassword) {
    showAlert('Please enter password', 'error');
    return;
  }

  if (newPassword !== confirmPassword) {
    showAlert('Passwords do not match', 'error');
    return;
  }

  if (newPassword.length < 6) {
    showAlert('Password must be at least 6 characters', 'error');
    return;
  }

  if (!currentResetToken) {
    showAlert('Reset token not found. Please check status again.', 'error');
    return;
  }

  try {
    console.log('Resetting password...');
    
    const res = await fetch('/api/auth/reset-password-with-token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ resetToken: currentResetToken, newPassword })
    });
    
    const data = await res.json();
    console.log('Reset response:', data);

    if (data.success) {
      showAlert('✓ Password reset successful! Redirecting to login...', 'success');
      setTimeout(() => {
        window.location.href = '/index.html';
      }, 2000);
    } else {
      showAlert(data.error || 'Password reset failed', 'error');
    }
  } catch (err) {
    console.error('Reset error:', err);
    showAlert('❌ Network error', 'error');
  }
});

// ===== CANCEL RESET =====
function cancelReset() {
  resetPasswordForm.classList.remove('show');
  document.getElementById('newPassword').value = '';
  document.getElementById('confirmPassword').value = '';
  document.getElementById('statusMessage').style.display = 'none';
}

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
