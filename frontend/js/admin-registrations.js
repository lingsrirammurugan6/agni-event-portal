async function loadRegistrations() {
  console.log('Loading registrations...');
  
  try {
    const res = await fetch('/api/admin/registrations', {
      credentials: 'include'
    });
    const data = await res.json();
    
    const list = document.getElementById('registrationsList');
    
    if (!data.data || data.data.length === 0) {
      list.innerHTML = '<p>No registrations yet</p>';
      return;
    }
    
    let html = '<table style="width:100%; border-collapse: collapse;">';
    html += '<tr style="background: #f0f0f0;"><th style="padding:10px; border:1px solid #ddd; text-align:left;">Event</th><th style="padding:10px; border:1px solid #ddd; text-align:left;">Date & Time</th><th style="padding:10px; border:1px solid #ddd; text-align:left;">Student</th><th style="padding:10px; border:1px solid #ddd; text-align:left;">Roll Number</th></tr>';
    
    data.data.forEach(reg => {
      const eventDateTime = `${reg.event_date} at ${reg.event_time}`;
      html += `
        <tr style="border-bottom:1px solid #eee;">
          <td style="padding:10px; border:1px solid #ddd;">${reg.event_name}</td>
          <td style="padding:10px; border:1px solid #ddd;">${eventDateTime}</td>
          <td style="padding:10px; border:1px solid #ddd;">${reg.student_name || 'N/A'}</td>
          <td style="padding:10px; border:1px solid #ddd;">${reg.roll_number || 'Guest'}</td>
        </tr>
      `;
    });
    
    html += '</table>';
    list.innerHTML = html;
  } catch (err) {
    console.error('Error loading registrations:', err);
    document.getElementById('registrationsList').innerHTML = '<p>Error loading registrations</p>';
  }
}
