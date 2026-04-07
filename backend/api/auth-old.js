const bcrypt = require('bcrypt');

module.exports = (app, connection) => {
  console.log('Loading auth routes...');

  // =====================
  // STUDENT LOGIN
  // =====================
  app.post('/api/auth/login', (req, res) => {
    console.log('POST /api/auth/login');
    const { rollNumber, password } = req.body;

    connection.query(
      'SELECT user_id, roll_number, password_hash, full_name FROM users WHERE roll_number = ? AND user_type = "student"',
      [rollNumber],
      (err, results) => {
        if (err) {
          console.error('❌ Database error:', err);
          return res.status(500).json({ error: 'Database error' });
        }

        if (!results || results.length === 0) {
          console.log('❌ Student not found:', rollNumber);
          return res.status(401).json({ error: 'Invalid roll number or password' });
        }

        const user = results[0];

        // Check if first-time user (no password set)
        if (!user.password_hash) {
          console.log('✓ First-time user, redirecting to setup:', rollNumber);
          req.session.userId = user.user_id;
          req.session.rollNumber = rollNumber;
          req.session.userType = 'student';
          
          return res.json({ 
            success: true, 
            firstTimeUser: true,
            message: 'Please complete registration'
          });
        }

        // Verify password
        bcrypt.compare(password, user.password_hash, (err, isMatch) => {
          if (err) {
            console.error('❌ Password error:', err);
            return res.status(500).json({ error: 'Error verifying password' });
          }

          if (!isMatch) {
            console.log('❌ Wrong password for:', rollNumber);
            return res.status(401).json({ error: 'Invalid roll number or password' });
          }

          req.session.userId = user.user_id;
          req.session.rollNumber = user.roll_number;
          req.session.userType = 'student';

          console.log('✓ Student login successful:', rollNumber);
          res.json({ 
            success: true, 
            firstTimeUser: false,
            message: 'Login successful'
          });
        });
      }
    );
  });

  // =====================
  // FIRST-TIME SETUP
  // =====================
  app.post('/api/auth/first-time-setup', (req, res) => {
    console.log('POST /api/auth/first-time-setup');
    
    if (!req.session.userId) {
      return res.status(403).json({ error: 'Not authenticated' });
    }

    const { rollNumber, fullName, department, email, phoneNumber, joiningYear, endingYear, password } = req.body;

    if (!fullName || !department || !email || !phoneNumber || !joiningYear || !endingYear || !password) {
      return res.status(400).json({ error: 'All fields required' });
    }

    // Calculate current year
    const currentDate = new Date();
    const currentYear = Math.min(endingYear - joiningYear, currentDate.getFullYear() - joiningYear + 1);

    // Hash password
    bcrypt.hash(password, 10, (err, hashedPassword) => {
      if (err) {
        console.error('❌ Hash error:', err);
        return res.status(500).json({ error: 'Error processing password' });
      }

      const query = `UPDATE users SET 
        full_name = ?,
        department = ?,
        email = ?,
        phone_number = ?,
        joining_year = ?,
        ending_year = ?,
        current_year = ?,
        password_hash = ?
        WHERE user_id = ?`;

      connection.query(
        query,
        [fullName, department, email, phoneNumber, joiningYear, endingYear, currentYear, hashedPassword, req.session.userId],
        (err) => {
          if (err) {
            console.error('❌ Database error:', err);
            return res.status(500).json({ error: 'Failed to save registration' });
          }

          console.log('✓ First-time setup completed for:', rollNumber);
          res.json({ success: true, message: 'Registration completed' });
        }
      );
    });
  });

  // =====================
  // ADMIN LOGIN
  // =====================
  app.post('/api/auth/admin-login', (req, res) => {
    console.log('POST /api/auth/admin-login');
    const { email, password } = req.body;

    connection.query(
      'SELECT user_id, email, password_hash FROM users WHERE email = ? AND user_type = "admin"',
      [email],
      (err, results) => {
        if (err) {
          console.error('❌ Database error:', err);
          return res.status(500).json({ error: 'Database error' });
        }

        if (!results || results.length === 0) {
          console.log('❌ Admin not found:', email);
          return res.status(401).json({ error: 'Invalid email or password' });
        }

        const user = results[0];

        bcrypt.compare(password, user.password_hash, (err, isMatch) => {
          if (err) {
            console.error('❌ Password error:', err);
            return res.status(500).json({ error: 'Error verifying password' });
          }

          if (!isMatch) {
            console.log('❌ Wrong password for admin:', email);
            return res.status(401).json({ error: 'Invalid email or password' });
          }

          req.session.userId = user.user_id;
          req.session.userType = 'admin';

          console.log('✓ Admin login successful:', email);
          res.json({ success: true, message: 'Login successful' });
        });
      }
    );
  });

  // =====================
  // CHECK AUTH
  // =====================
  app.get('/api/auth/check', (req, res) => {
    if (!req.session.userId) {
      return res.json({ loggedIn: false });
    }
    res.json({ 
      loggedIn: true, 
      userType: req.session.userType,
      userId: req.session.userId,
      rollNumber: req.session.rollNumber
    });
  });

  // =====================
  // LOGOUT
  // =====================
  app.post('/api/auth/logout', (req, res) => {
    req.session.destroy();
    console.log('✓ User logged out');
    res.json({ success: true });
  });

  // =====================
  // PASSWORD RESET - REQUEST
  // =====================
  app.post('/api/auth/request-password-reset', (req, res) => {
    console.log('POST /api/auth/request-password-reset');
    const { rollNumber } = req.body;

    if (!rollNumber) {
      return res.status(400).json({ error: 'Roll number required' });
    }

    connection.query(
      'SELECT user_id FROM users WHERE roll_number = ? AND user_type = "student"',
      [rollNumber],
      (err, results) => {
        if (err) {
          console.error('❌ Database error:', err);
          return res.status(500).json({ error: 'Database error' });
        }

        if (!results || results.length === 0) {
          return res.status(404).json({ error: 'Student not found' });
        }

        const user = results[0];

        // Check if already pending
        connection.query(
          'SELECT * FROM password_reset_requests WHERE user_id = ? AND status = "pending"',
          [user.user_id],
          (err, pendingReqs) => {
            if (pendingReqs && pendingReqs.length > 0) {
              return res.status(400).json({ error: 'Reset request already pending approval' });
            }

            // Create new request
            connection.query(
              'INSERT INTO password_reset_requests (user_id, status) VALUES (?, "pending")',
              [user.user_id],
              (err, result) => {
                if (err) {
                  console.error('❌ Database error:', err);
                  return res.status(500).json({ error: 'Failed to create request' });
                }

                console.log('✓ Password reset requested for:', rollNumber);
                res.json({ success: true, message: 'Request sent to admin' });
              }
            );
          }
        );
      }
    );
  });

  // =====================
  // PASSWORD RESET - CHECK STATUS
  // =====================
  app.get('/api/auth/check-reset-status/:rollNumber', (req, res) => {
    console.log('GET /api/auth/check-reset-status');
    const { rollNumber } = req.params;

    connection.query(
      `SELECT 
        prr.request_id,
        prr.status,
        prr.reset_token,
        prr.reset_token_expiry
      FROM password_reset_requests prr
      JOIN users u ON prr.user_id = u.user_id
      WHERE u.roll_number = ? AND prr.status IN ('approved', 'pending')
      ORDER BY prr.created_at DESC
      LIMIT 1`,
      [rollNumber],
      (err, results) => {
        if (err) {
          console.error('❌ Database error:', err);
          return res.status(500).json({ error: 'Database error' });
        }

        if (!results || results.length === 0) {
          return res.json({ success: false, status: 'not_found' });
        }

        const request = results[0];
        console.log('✓ Reset status checked:', request.status);
        res.json({ 
          success: true, 
          status: request.status,
          requestId: request.request_id,
          resetToken: request.reset_token,
          expiresAt: request.reset_token_expiry
        });
      }
    );
  });

  // =====================
  // PASSWORD RESET - WITH TOKEN
  // =====================
  app.post('/api/auth/reset-password-with-token', (req, res) => {
    console.log('POST /api/auth/reset-password-with-token');
    const { resetToken, newPassword } = req.body;

    if (!resetToken || !newPassword) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    connection.query(
      'SELECT user_id, reset_token_expiry FROM password_reset_requests WHERE reset_token = ? AND status = "approved"',
      [resetToken],
      (err, results) => {
        if (err) {
          console.error('❌ Database error:', err);
          return res.status(500).json({ error: 'Database error' });
        }

        if (!results || results.length === 0) {
          return res.status(400).json({ error: 'Invalid or expired token' });
        }

        const request = results[0];

        // Check expiration
        if (new Date() > new Date(request.reset_token_expiry)) {
          return res.status(400).json({ error: 'Token has expired' });
        }

        // Hash new password
        bcrypt.hash(newPassword, 10, (err, hashedPassword) => {
          if (err) {
            console.error('❌ Hash error:', err);
            return res.status(500).json({ error: 'Error processing password' });
          }

          // Update password
          connection.query(
            'UPDATE users SET password_hash = ? WHERE user_id = ?',
            [hashedPassword, request.user_id],
            (err) => {
              if (err) {
                console.error('❌ Database error:', err);
                return res.status(500).json({ error: 'Failed to reset password' });
              }

              // Mark as completed
              connection.query(
                'UPDATE password_reset_requests SET status = "completed" WHERE reset_token = ?',
                [resetToken],
                () => {}
              );

              console.log('✓ Password reset completed');
              res.json({ success: true, message: 'Password reset successfully' });
            }
          );
        });
      }
    );
  });
};


  // =====================
  // CHECK USER (First-time or existing)
  // =====================
  app.post('/api/auth/check-user', (req, res) => {
    console.log('POST /api/auth/check-user');
    const { rollNumber } = req.body;

    if (!rollNumber) {
      return res.status(400).json({ error: 'Roll number required' });
    }

    connection.query(
      'SELECT user_id, password_hash FROM users WHERE roll_number = ? AND user_type = "student"',
      [rollNumber],
      (err, results) => {
        if (err) {
          console.error('Database error:', err);
          return res.status(500).json({ error: 'Database error' });
        }

        if (!results || results.length === 0) {
          console.log('User not found:', rollNumber);
          return res.json({ exists: false, hasPassword: false });
        }

        const user = results[0];
        const hasPassword = user.password_hash !== null && user.password_hash !== '';

        console.log('User found:', rollNumber, 'Has password:', hasPassword);
        res.json({ 
          exists: true, 
          hasPassword: hasPassword
        });
      }
    );
  });
