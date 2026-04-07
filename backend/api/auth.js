const bcrypt = require('bcrypt');

module.exports = (app, pool) => {
  console.log('Loading auth routes...');

  app.post('/api/auth/check-user', (req, res) => {
    const { rollNumber } = req.body;
    if (!rollNumber) return res.status(400).json({ error: 'Roll number required' });
    pool.query(
      'SELECT user_id, password_hash FROM users WHERE roll_number = ? AND user_type = "student"',
      [rollNumber],
      (err, results) => {
        if (err) return res.status(500).json({ error: 'Database error' });
        if (!results || results.length === 0) return res.json({ exists: false, hasPassword: false });
        res.json({ exists: true, hasPassword: !!results[0].password_hash });
      }
    );
  });

  app.post('/api/auth/login', (req, res) => {
    console.log('POST /api/auth/login');
    const { rollNumber, password } = req.body;
    if (!rollNumber || !password) return res.status(400).json({ error: 'Roll number and password required' });
    pool.query(
      'SELECT user_id, roll_number, password_hash, full_name, user_type FROM users WHERE roll_number = ? AND user_type = "student"',
      [rollNumber],
      (err, results) => {
        if (err) return res.status(500).json({ error: 'Database error' });
        if (!results || results.length === 0) return res.status(401).json({ error: 'Invalid roll number or password' });
        const user = results[0];
        if (!user.password_hash) {
          req.session.userId = user.user_id;
          req.session.rollNumber = rollNumber;
          req.session.userType = 'student';
          return req.session.save(() => res.json({ success: true, firstTimeUser: true }));
        }
        bcrypt.compare(password, user.password_hash, (err, isMatch) => {
          if (err) return res.status(500).json({ error: 'Error verifying password' });
          if (!isMatch) return res.status(401).json({ error: 'Invalid roll number or password' });
          req.session.userId = user.user_id;
          req.session.rollNumber = user.roll_number;
          req.session.userType = 'student';
          req.session.save(() => {
            console.log('✓ Student login:', rollNumber, 'Session:', req.session.userId);
            res.json({ success: true, firstTimeUser: false });
          });
        });
      }
    );
  });

  app.post('/api/auth/first-time-setup', async (req, res) => {
    console.log('POST /api/auth/first-time-setup', req.body);
    try {
      const { rollNumber, fullName, department, email, phoneNumber, joiningYear, endingYear, password } = req.body;
      if (!rollNumber || !password) return res.status(400).json({ error: 'Roll number and password required' });
      if (password.length < 6) return res.status(400).json({ error: 'Password must be at least 6 characters' });

      const [users] = await pool.promise().query(
        'SELECT user_id FROM users WHERE roll_number = ? AND user_type = "student"',
        [rollNumber]
      );
      if (!users.length) return res.status(404).json({ error: 'Roll number not found. Contact admin.' });

      const userId = users[0].user_id;
      const hashedPassword = await bcrypt.hash(password, 10);
      const currentYear = (joiningYear && endingYear)
        ? Math.min(parseInt(endingYear) - parseInt(joiningYear), new Date().getFullYear() - parseInt(joiningYear) + 1)
        : null;

      await pool.promise().query(
        `UPDATE users SET
          full_name = ?, department = ?, email = ?,
          phone_number = ?, joining_year = ?, ending_year = ?,
          current_year = ?, password_hash = ?, profile_complete = 1
         WHERE user_id = ?`,
        [fullName||null, department||null, email||null, phoneNumber||null,
         joiningYear||null, endingYear||null, currentYear, hashedPassword, userId]
      );

      req.session.userId = userId;
      req.session.rollNumber = rollNumber;
      req.session.userType = 'student';
      await new Promise((resolve, reject) => req.session.save(err => err ? reject(err) : resolve()));

      console.log('✓ First-time setup done:', rollNumber);
      res.json({ success: true, message: 'Registration complete' });
    } catch (err) {
      console.error('❌ Setup error:', err);
      res.status(500).json({ error: err.message });
    }
  });

  app.post('/api/auth/admin-login', (req, res) => {
    console.log('POST /api/auth/admin-login');
    const { email, password } = req.body;
    if (!email || !password) return res.status(400).json({ error: 'Email and password required' });
    pool.query(
      'SELECT user_id, email, password_hash FROM users WHERE email = ? AND user_type = "admin"',
      [email],
      (err, results) => {
        if (err) return res.status(500).json({ error: 'Database error' });
        if (!results || results.length === 0) return res.status(401).json({ error: 'Invalid email or password' });
        const user = results[0];
        bcrypt.compare(password, user.password_hash, (err, isMatch) => {
          if (err) return res.status(500).json({ error: 'Error verifying password' });
          if (!isMatch) return res.status(401).json({ error: 'Invalid email or password' });
          req.session.userId = user.user_id;
          req.session.userType = 'admin';
          req.session.save(() => {
            console.log('✓ Admin login:', email);
            res.json({ success: true });
          });
        });
      }
    );
  });

  app.get('/api/auth/check', (req, res) => {
    console.log('GET /api/auth/check session:', req.session.userId, req.session.userType);
    if (!req.session.userId) return res.json({ loggedIn: false });
    res.json({
      loggedIn: true,
      userType: req.session.userType,
      userId: req.session.userId,
      rollNumber: req.session.rollNumber
    });
  });

  app.post('/api/auth/logout', (req, res) => {
    req.session.destroy();
    res.json({ success: true });
  });

  app.post('/api/auth/request-password-reset', (req, res) => {
    const { rollNumber } = req.body;
    if (!rollNumber) return res.status(400).json({ error: 'Roll number required' });
    pool.query(
      'SELECT user_id FROM users WHERE roll_number = ? AND user_type = "student"',
      [rollNumber],
      (err, results) => {
        if (err) return res.status(500).json({ error: 'Database error' });
        if (!results || results.length === 0) return res.status(404).json({ error: 'Student not found' });
        const userId = results[0].user_id;
        pool.query(
          'SELECT request_id FROM password_reset_requests WHERE user_id = ? AND status = "pending"',
          [userId],
          (err, pending) => {
            if (pending && pending.length > 0) return res.status(400).json({ error: 'Reset request already pending' });
            pool.query(
              'INSERT INTO password_reset_requests (user_id, status) VALUES (?, "pending")',
              [userId],
              (err) => {
                if (err) return res.status(500).json({ error: 'Failed to submit request' });
                res.json({ success: true, message: 'Request submitted. Wait for admin approval.' });
              }
            );
          }
        );
      }
    );
  });

  app.get('/api/auth/check-reset-status/:rollNumber', (req, res) => {
    const { rollNumber } = req.params;
    pool.query(
      `SELECT prr.request_id, prr.status, prr.reset_token, prr.reset_token_expiry
       FROM password_reset_requests prr
       JOIN users u ON prr.user_id = u.user_id
       WHERE u.roll_number = ? AND prr.status IN ('pending','approved')
       ORDER BY prr.created_at DESC LIMIT 1`,
      [rollNumber],
      (err, results) => {
        if (err) return res.status(500).json({ error: 'Database error' });
        if (!results || results.length === 0) return res.json({ success: false, status: 'not_found' });
        const r = results[0];
        res.json({ success: true, status: r.status, requestId: r.request_id, resetToken: r.reset_token, expiresAt: r.reset_token_expiry });
      }
    );
  });

  app.post('/api/auth/reset-password-with-token', (req, res) => {
    const { resetToken, newPassword } = req.body;
    if (!resetToken || !newPassword) return res.status(400).json({ error: 'Token and password required' });
    if (newPassword.length < 6) return res.status(400).json({ error: 'Password must be at least 6 characters' });
    pool.query(
      'SELECT user_id, reset_token_expiry FROM password_reset_requests WHERE reset_token = ? AND status = "approved"',
      [resetToken],
      (err, results) => {
        if (err) return res.status(500).json({ error: 'Database error' });
        if (!results || results.length === 0) return res.status(400).json({ error: 'Invalid or expired token' });
        const request = results[0];
        if (new Date() > new Date(request.reset_token_expiry)) return res.status(400).json({ error: 'Token expired. Request again.' });
        bcrypt.hash(newPassword, 10, (err, hashedPassword) => {
          if (err) return res.status(500).json({ error: 'Error processing password' });
          pool.query('UPDATE users SET password_hash = ? WHERE user_id = ?', [hashedPassword, request.user_id], (err) => {
            if (err) return res.status(500).json({ error: 'Failed to reset password' });
            pool.query('UPDATE password_reset_requests SET status = "completed" WHERE reset_token = ?', [resetToken], () => {});
            res.json({ success: true, message: 'Password reset successfully.' });
          });
        });
      }
    );
  });
};
