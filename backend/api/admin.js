const crypto = require('crypto');
const bcrypt = require('bcrypt');

module.exports = (app, pool) => {
  console.log('Loading admin routes...');

  function adminOnly(req, res, next) {
    if (!req.session.userId || req.session.userType !== 'admin') {
      return res.status(403).json({ error: 'Admin access required' });
    }
    next();
  }

  // STATS
  app.get('/api/admin/stats', adminOnly, (req, res) => {
    pool.query(
      `SELECT
        (SELECT COUNT(*) FROM users WHERE user_type='student') AS total_students,
        (SELECT COUNT(*) FROM events WHERE is_published=1)     AS total_events,
        (SELECT COUNT(*) FROM registrations)                   AS total_registrations,
        (SELECT COUNT(*) FROM registrations WHERE registration_type='guest') AS guest_registrations,
        (SELECT COUNT(*) FROM password_reset_requests WHERE status='pending') AS pending_resets`,
      (err, results) => {
        if (err) return res.status(500).json({ error: 'Database error' });
        res.json({ success: true, data: results[0] });
      }
    );
  });

  // GET ALL REGISTRATIONS
  app.get('/api/admin/registrations', adminOnly, (req, res) => {
    pool.query(
      `SELECT r.registration_id,r.serial_number,r.registration_token,r.registration_count,
        r.event_id,r.user_id,r.registration_type,r.attended,r.registered_at,
        r.guest_name,r.guest_email,r.guest_phone,r.guest_college,r.guest_department,
        e.event_name,e.event_date,e.event_time,e.venue,
        u.roll_number,u.full_name,u.email AS student_email,
        u.phone_number AS student_phone,u.department AS student_department
       FROM registrations r
       LEFT JOIN events e ON r.event_id=e.event_id
       LEFT JOIN users u ON r.user_id=u.user_id
       ORDER BY r.registered_at DESC`,
      (err, results) => {
        if (err) return res.status(500).json({ error: 'Database error' });
        const data=results.map(r=>({
          registration_id:r.registration_id, serial_number:r.serial_number,
          registration_token:r.registration_token, event_id:r.event_id,
          event_name:r.event_name,
          event_date:r.event_date?r.event_date.toISOString().split('T')[0]:null,
          event_time:r.event_time?r.event_time.toString().substring(0,5):null,
          venue:r.venue, registration_type:r.registration_type, attended:r.attended,
          registered_at:r.registered_at,
          display_name:r.registration_type==='student'?r.full_name:r.guest_name,
          display_email:r.registration_type==='student'?r.student_email:r.guest_email,
          display_phone:r.registration_type==='student'?r.student_phone:r.guest_phone,
          display_department:r.registration_type==='student'?r.student_department:r.guest_department,
          roll_number:r.roll_number, guest_name:r.guest_name, guest_email:r.guest_email,
          guest_phone:r.guest_phone, guest_college:r.guest_college, guest_department:r.guest_department
        }));
        console.log('✓ Registrations fetched:', data.length);
        res.json({ success: true, data });
      }
    );
  });

  // MARK ATTENDED
  app.post('/api/admin/registrations/:id/attend', adminOnly, (req, res) => {
    pool.query('UPDATE registrations SET attended=? WHERE registration_id=?',
      [req.body.attended?1:0, req.params.id],
      (err, result) => {
        if (err) return res.status(500).json({ error: 'Database error' });
        res.json({ success: true, attended: req.body.attended?1:0 });
      }
    );
  });

  // DELETE REGISTRATION
  app.delete('/api/admin/registrations/:id', adminOnly, (req, res) => {
    pool.query('DELETE FROM registrations WHERE registration_id=?', [req.params.id], (err, result) => {
      if (err) return res.status(500).json({ error: 'Database error' });
      if (result.affectedRows===0) return res.status(404).json({ error: 'Not found' });
      res.json({ success: true });
    });
  });

  // GET ALL USERS
  app.get('/api/admin/users', adminOnly, (req, res) => {
    pool.query(
      `SELECT serial_number,user_id,roll_number,full_name,user_type,department,
              email,phone_number,joining_year,ending_year,current_year,created_at
       FROM users ORDER BY user_type DESC, serial_number ASC`,
      (err, results) => {
        if (err) return res.status(500).json({ error: 'Database error' });
        console.log('✓ Users fetched:', results.length);
        res.json({ success: true, data: results });
      }
    );
  });

  // DELETE USER
  app.delete('/api/admin/users/:id', adminOnly, (req, res) => {
    const { id } = req.params;
    // Prevent deleting self
    if (parseInt(id) === req.session.userId) {
      return res.status(400).json({ error: 'You cannot delete your own account' });
    }
    pool.query('DELETE FROM users WHERE user_id=?', [id], (err, result) => {
      if (err) return res.status(500).json({ error: 'Database error' });
      if (result.affectedRows===0) return res.status(404).json({ error: 'User not found' });
      console.log('✓ User deleted:', id);
      res.json({ success: true });
    });
  });

  // GET PASSWORD RESET REQUESTS
  app.get('/api/admin/password-reset-requests', adminOnly, (req, res) => {
    pool.query(
      `SELECT prr.request_id,prr.user_id,prr.status,prr.reset_token,
              prr.reset_token_expiry,prr.created_at,prr.approved_at,
              u.roll_number,u.full_name,u.email,u.phone_number
       FROM password_reset_requests prr
       LEFT JOIN users u ON prr.user_id=u.user_id
       WHERE prr.status IN ('pending','approved')
       ORDER BY prr.created_at DESC`,
      (err, results) => {
        if (err) return res.status(500).json({ error: 'Database error', detail: err.message });
        console.log('✓ Reset requests fetched:', results.length);
        res.json({ success: true, data: results });
      }
    );
  });

  // APPROVE RESET
  app.post('/api/admin/approve-password-reset', adminOnly, (req, res) => {
    const { request_id } = req.body;
    if (!request_id) return res.status(400).json({ error: 'Request ID required' });
    const resetToken=crypto.randomBytes(32).toString('hex');
    const expiry=new Date(Date.now()+2*60*60*1000);
    pool.query(
      `UPDATE password_reset_requests SET status='approved',reset_token=?,reset_token_expiry=?,approved_by=?,approved_at=NOW() WHERE request_id=? AND status='pending'`,
      [resetToken, expiry, req.session.userId, request_id],
      (err, result) => {
        if (err) return res.status(500).json({ error: 'Database error' });
        if (result.affectedRows===0) return res.status(404).json({ error: 'Not found or already processed' });
        res.json({ success: true });
      }
    );
  });

  // REJECT RESET
  app.post('/api/admin/reject-password-reset', adminOnly, (req, res) => {
    const { request_id } = req.body;
    if (!request_id) return res.status(400).json({ error: 'Request ID required' });
    pool.query(
      `UPDATE password_reset_requests SET status='rejected',approved_by=?,approved_at=NOW() WHERE request_id=? AND status='pending'`,
      [req.session.userId, request_id],
      (err, result) => {
        if (err) return res.status(500).json({ error: 'Database error' });
        if (result.affectedRows===0) return res.status(404).json({ error: 'Not found or already processed' });
        res.json({ success: true });
      }
    );
  });

  // CREATE EVENT
  app.post('/api/admin/events', adminOnly, (req, res) => {
    const { event_name, event_description, event_date, event_time, venue, organizer, max_capacity } = req.body;
    if (!event_name||!event_date||!event_time) return res.status(400).json({ error: 'Name, date and time required' });
    pool.query(
      `INSERT INTO events (event_name,event_description,event_date,event_time,venue,organizer,max_capacity,created_by,is_published) VALUES (?,?,?,?,?,?,?,?,1)`,
      [event_name, event_description||'', event_date, event_time, venue||'', organizer||'', max_capacity||null, req.session.userId],
      (err, result) => {
        if (err) return res.status(500).json({ error: 'Failed to create event' });
        console.log('✓ Event created:', result.insertId);
        res.json({ success: true, event_id: result.insertId });
      }
    );
  });

  // EDIT EVENT
  app.put('/api/admin/events/:id', adminOnly, (req, res) => {
    const { id } = req.params;
    const { event_name, event_description, event_date, event_time, venue, organizer, max_capacity } = req.body;
    if (!event_name||!event_date||!event_time) return res.status(400).json({ error: 'Name, date and time required' });
    pool.query(
      `UPDATE events SET event_name=?,event_description=?,event_date=?,event_time=?,venue=?,organizer=?,max_capacity=? WHERE event_id=?`,
      [event_name, event_description||'', event_date, event_time, venue||'', organizer||'', max_capacity||null, id],
      (err, result) => {
        if (err) return res.status(500).json({ error: 'Database error' });
        if (result.affectedRows===0) return res.status(404).json({ error: 'Event not found' });
        console.log('✓ Event updated:', id);
        res.json({ success: true });
      }
    );
  });

  // DELETE EVENT
  app.delete('/api/admin/events/:id', adminOnly, (req, res) => {
    pool.query('DELETE FROM events WHERE event_id=?', [req.params.id], (err, result) => {
      if (err) return res.status(500).json({ error: 'Database error' });
      if (result.affectedRows===0) return res.status(404).json({ error: 'Event not found' });
      console.log('✓ Event deleted:', req.params.id);
      res.json({ success: true });
    });
  });

  // ADD ROLL NUMBERS
  app.post('/api/admin/add-roll-numbers', adminOnly, async (req, res) => {
    const { rollNumbers, department } = req.body;
    if (!rollNumbers||!rollNumbers.length) return res.status(400).json({ error: 'No roll numbers provided' });
    let added=0, skipped=0, skippedList=[];
    try{
      for (const roll of rollNumbers) {
        const trimmed=roll.trim(); if (!trimmed) continue;
        const [existing]=await pool.promise().query('SELECT user_id FROM users WHERE roll_number=?',[trimmed]);
        if (existing.length>0){ skipped++; skippedList.push(trimmed); continue; }
        await pool.promise().query('INSERT INTO users (roll_number,user_type,department) VALUES (?,\"student\",?)',[trimmed, department||null]);
        added++;
      }
      res.json({ success: true, added, skipped, skippedList });
    }catch(err){ res.status(500).json({ error: err.message }); }
  });

  // CREATE ADMIN USER (primary admin only — user_id=1)
  app.post('/api/admin/create-admin', adminOnly, async (req, res) => {
    // Only primary admin (user_id === 1) can create other admins
    if (req.session.userId !== 1) {
      return res.status(403).json({ error: 'Only the primary admin can create new admin users' });
    }
    const { email, password, full_name } = req.body;
    if (!email||!password||!full_name) return res.status(400).json({ error: 'Name, email and password required' });
    if (password.length<6) return res.status(400).json({ error: 'Password must be at least 6 characters' });
    try{
      const [existing]=await pool.promise().query('SELECT user_id FROM users WHERE email=?',[email]);
      if (existing.length>0) return res.status(400).json({ error: 'Email already exists' });
      const hashed=await bcrypt.hash(password,10);
      const roll='ADM-'+Date.now();
      await pool.promise().query(
        'INSERT INTO users (roll_number,full_name,email,password_hash,user_type,profile_complete) VALUES (?,?,?,?,\"admin\",1)',
        [roll, full_name, email, hashed]
      );
      console.log('✓ Admin created:', email);
      res.json({ success: true, message: 'Admin user created successfully' });
    }catch(err){ res.status(500).json({ error: err.message }); }
  });


  // =====================
  // CHANGE OWN PASSWORD (any admin)
  // =====================
  app.post('/api/admin/change-password', adminOnly, async (req, res) => {
    console.log('POST /api/admin/change-password');
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword) return res.status(400).json({ error: 'All fields required' });
    if (newPassword.length < 6) return res.status(400).json({ error: 'New password must be at least 6 characters' });
    try {
      const [users] = await pool.promise().query('SELECT password_hash FROM users WHERE user_id = ?', [req.session.userId]);
      if (!users.length) return res.status(404).json({ error: 'Admin not found' });
      const match = await bcrypt.compare(currentPassword, users[0].password_hash);
      if (!match) return res.status(401).json({ error: 'Current password is incorrect' });
      const hashed = await bcrypt.hash(newPassword, 10);
      await pool.promise().query('UPDATE users SET password_hash = ? WHERE user_id = ?', [hashed, req.session.userId]);
      console.log('✓ Admin password changed for user:', req.session.userId);
      res.json({ success: true, message: 'Password changed successfully' });
    } catch (err) {
      console.error('❌ Change password error:', err);
      res.status(500).json({ error: err.message });
    }
  });

  // =====================
  // RESET SECONDARY ADMIN PASSWORD (primary admin only)
  // =====================
  app.post('/api/admin/reset-admin-password', adminOnly, async (req, res) => {
    console.log('POST /api/admin/reset-admin-password');
    if (req.session.userId !== 1) return res.status(403).json({ error: 'Only the primary admin can reset other admin passwords' });
    const { targetUserId, newPassword } = req.body;
    if (!targetUserId || !newPassword) return res.status(400).json({ error: 'All fields required' });
    if (newPassword.length < 6) return res.status(400).json({ error: 'Password must be at least 6 characters' });
    if (parseInt(targetUserId) === 1) return res.status(400).json({ error: 'Cannot reset primary admin password this way. Use Change Password instead.' });
    try {
      const [users] = await pool.promise().query('SELECT user_id, user_type FROM users WHERE user_id = ?', [targetUserId]);
      if (!users.length) return res.status(404).json({ error: 'User not found' });
      if (users[0].user_type !== 'admin') return res.status(400).json({ error: 'Target user is not an admin' });
      const hashed = await bcrypt.hash(newPassword, 10);
      await pool.promise().query('UPDATE users SET password_hash = ? WHERE user_id = ?', [hashed, targetUserId]);
      console.log('✓ Admin password reset for user:', targetUserId);
      res.json({ success: true, message: 'Password reset successfully' });
    } catch (err) {
      console.error('❌ Reset admin password error:', err);
      res.status(500).json({ error: err.message });
    }
  });

};