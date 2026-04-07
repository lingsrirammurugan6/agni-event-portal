module.exports = (app, pool) => {
  console.log('Loading student routes...');

  app.get('/api/student/profile', (req, res) => {
    console.log('GET /api/student/profile');
    if (!req.session.userId || req.session.userType !== 'student') return res.status(403).json({ error: 'Student login required' });
    pool.query(
      `SELECT user_id, roll_number, full_name, email, phone_number, department,
              joining_year, ending_year, current_year, created_at
       FROM users WHERE user_id = ?`,
      [req.session.userId],
      (err, results) => {
        if (err) return res.status(500).json({ error: 'Database error' });
        if (!results || results.length === 0) return res.status(404).json({ error: 'Student not found' });
        const p = results[0];
        // Recalculate current_year if not set but joining_year exists
        if (!p.current_year && p.joining_year) {
          p.current_year = new Date().getFullYear() - parseInt(p.joining_year) + 1;
        }
        console.log('✓ Profile fetched for user:', req.session.userId);
        res.json({ success: true, data: p });
      }
    );
  });

  app.put('/api/student/profile', (req, res) => {
    console.log('PUT /api/student/profile');
    if (!req.session.userId || req.session.userType !== 'student') return res.status(403).json({ error: 'Student login required' });
    const { full_name, email, phone_number, department } = req.body;
    if (!full_name || !email || !phone_number || !department) return res.status(400).json({ error: 'All fields required' });
    if (!/^\d{10}$/.test(phone_number)) return res.status(400).json({ error: 'Phone must be 10 digits' });
    pool.query(
      `UPDATE users SET full_name=?, email=?, phone_number=?, department=? WHERE user_id=?`,
      [full_name, email, phone_number, department, req.session.userId],
      (err) => {
        if (err) {
          if (err.code === 'ER_DUP_ENTRY') return res.status(400).json({ error: 'Email already in use by another account' });
          return res.status(500).json({ error: 'Database error' });
        }
        console.log('✓ Profile updated for user:', req.session.userId);
        res.json({ success: true, message: 'Profile updated' });
      }
    );
  });

  app.get('/api/student/stats', (req, res) => {
    if (!req.session.userId || req.session.userType !== 'student') return res.status(403).json({ error: 'Student login required' });
    pool.query(
      `SELECT
        (SELECT COUNT(*) FROM events WHERE is_published=1) AS total_events,
        (SELECT COUNT(*) FROM registrations WHERE user_id=?) AS my_registrations,
        (SELECT COUNT(*) FROM registrations WHERE user_id=? AND attended=1) AS attended_count`,
      [req.session.userId, req.session.userId],
      (err, results) => {
        if (err) return res.status(500).json({ error: 'Database error' });
        res.json({ success: true, data: results[0] });
      }
    );
  });
};
