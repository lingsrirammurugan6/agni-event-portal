async function loadUsers() {
  console.log('Loading users...');
  
  try {
    const res = await fetch('/api/admin/users', {
      credentials: 'include'
    });
    const data = await res.json();
    
    const list = document.getElementById('usersList');
    
    if (!data.data || data.data.length === 0) {
      list.innerHTML = '<p>No users</p>';
      return;
    }
    
    let html = '<table style="width:100%; border-collapse: collapse;">';
    html += '<tr style="background: #f0f0f0;"><th style="padding:10px; border:1px solid #ddd; text-align:left;">Name</th><th style="padding:10px; border:1px solid #ddd; text-align:left;">Roll Number</th><th style="padding:10px; border:1px solid #ddd; text-align:left;">Email</th><th style="padding:10px; border:1px solid #ddd; text-align:left;">Phone</th><th style="padding:10px; border:1px solid #ddd; text-align:left;">Type</th></tr>';
    
    data.data.forEach(user => {
      const phone = user.phone_number || '-';
      html += `
        <tr style="border-bottom:1px solid #eee;">
          <td style="padding:10px; border:1px solid #ddd;">${user.full_name || 'N/A'}</td>
          <td style="padding:10px; border:1px solid #ddd;">${user.roll_number || 'N/A'}</td>
          <td style="padding:10px; border:1px solid #ddd;">${user.email}</td>
          <td style="padding:10px; border:1px solid #ddd;">${phone}</td>
          <td style="padding:10px; border:1px solid #ddd;"><span style="background:${user.user_type === 'admin' ? '#667eea' : '#51cf66'}; color:white; padding:5px 10px; border-radius:3px;">${user.user_type}</span></td>
        </tr>
      `;
    });
    
    html += '</table>';
    list.innerHTML = html;
  } catch (err) {
    console.error('Error loading users:', err);
    document.getElementById('usersList').innerHTML = '<p>Error loading users</p>';
  }
}
