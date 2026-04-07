const crypto = require('crypto');

module.exports = (app, connection) => {
  console.log('Loading password reset routes...');

  // Student: Request password reset
  app.post('/api/auth/request-password-reset', (req, res) => {
    const { rollNumber } = req.body;
    console.log('📍 Password reset request for roll number:', rollNumber);

    if (!rollNumber) {
      console.log('❌ Roll number missing');
      return res.status(400).json({ error: 'Roll number required' });
    }

    connection.query(
      'SELECT user_id, full_name, email FROM users WHERE roll_number = ? AND user_type = "student"',
      [rollNumber],
      (err, results) => {
        if (err) {
          console.error('❌ Database error:', err);
          return res.status(500).json({ error: 'Database error' });
        }

        console.log('✓ Query results:', results);

        if (!results || results.length === 0) {
          console.log('❌ Student not found with roll number:', rollNumber);
          return res.status(404).json({ error: 'Student not found' });
        }

        const user = results[0];
        console.log('✓ Student found:', user.full_name, 'ID:', user.user_id);

        // Create reset request
        console.log('📝 Creating password reset request...');
        connection.query(
          'INSERT INTO password_reset_requests (user_id, request_type, status) VALUES (?, "student", "pending")',
          [user.user_id],
          (err, result) => {
            if (err) {
              console.error('❌ Failed to insert:', err);
              return res.status(500).json({ error: 'Failed to create request' });
            }

            console.log('✅ Password reset request created! ID:', result.insertId);
            res.json({ 
              success: true, 
              message: 'Request sent to admin. Wait for approval.'
            });
          }
        );
      }
    );
  });

  // Admin: Get pending reset requests
  app.get('/api/admin/password-reset-requests', (req, res) => {
    console.log('📍 GET /api/admin/password-reset-requests');
    
    if (!req.session.userId || req.session.userType !== 'admin') {
      console.log('❌ Not admin');
      return res.status(403).json({ error: 'Admin access required' });
    }

    const query = `SELECT 
      prr.request_id,
      prr.status,
      prr.created_at,
      u.user_id,
      u.full_name,
      u.roll_number,
      u.email
    FROM password_reset_requests prr
    JOIN users u ON prr.user_id = u.user_id
    WHERE prr.status IN ('pending', 'approved')
    ORDER BY prr.created_at DESC`;

    console.log('🔍 Executing query...');
    connection.query(query, (err, results) => {
      if (err) {
        console.error('❌ Database error:', err);
        return res.status(500).json({ error: 'Database error: ' + err.message });
      }

      console.log('✅ Found', results.length, 'reset requests');
      results.forEach(r => {
        console.log('   -', r.full_name, '(' + r.roll_number + '):', r.status);
      });
      
      res.json({ success: true, data: results });
    });
  });

  // Admin: Approve reset request
  app.post('/api/admin/approve-password-reset', (req, res) => {
    console.log('📍 POST /api/admin/approve-password-reset');
    
    if (!req.session.userId || req.session.userType !== 'admin') {
      return res.status(403).json({ error: 'Admin access required' });
    }

    const { requestId } = req.body;
    console.log('Request ID:', requestId);

    if (!requestId) {
      return res.status(400).json({ error: 'Request ID required' });
    }

    const resetToken = crypto.randomBytes(32).toString('hex');

    connection.query(
      'UPDATE password_reset_requests SET status = "approved", reset_token = ?, reset_token_expiry = DATE_ADD(NOW(), INTERVAL 2 HOUR), approved_by = ?, approved_at = NOW() WHERE request_id = ?',
      [resetToken, req.session.userId, requestId],
      (err) => {
        if (err) {
          console.error('❌ Error:', err);
          return res.status(500).json({ error: 'Failed to approve' });
        }

        console.log('✅ Password reset approved for request:', requestId);
        res.json({ success: true, message: 'Reset request approved' });
      }
    );
  });

  // Admin: Reject reset request
  app.post('/api/admin/reject-password-reset', (req, res) => {
    if (!req.session.userId || req.session.userType !== 'admin') {
      return res.status(403).json({ error: 'Admin access required' });
    }

    const { requestId } = req.body;

    if (!requestId) {
      return res.status(400).json({ error: 'Request ID required' });
    }

    connection.query(
      'UPDATE password_reset_requests SET status = "rejected" WHERE request_id = ?',
      [requestId],
      (err) => {
        if (err) {
          console.error(err);
          return res.status(500).json({ error: 'Failed to reject' });
        }

        console.log('✓ Password reset rejected for request:', requestId);
        res.json({ success: true, message: 'Reset request rejected' });
      }
    );
  });

  // Student: Check if approved
  app.get('/api/auth/check-reset-status/:rollNumber', (req, res) => {
    const { rollNumber } = req.params;

    connection.query(
      `SELECT 
        prr.request_id,
        prr.status,
        prr.reset_token,
        prr.reset_token_expiry,
        u.user_id
      FROM password_reset_requests prr
      JOIN users u ON prr.user_id = u.user_id
      WHERE u.roll_number = ? AND prr.status IN ('approved', 'pending')
      ORDER BY prr.created_at DESC
      LIMIT 1`,
      [rollNumber],
      (err, results) => {
        if (err) {
          console.error(err);
          return res.status(500).json({ error: 'Database error' });
        }

        if (!results || results.length === 0) {
          return res.json({ success: false, status: 'not_found' });
        }

        const request = results[0];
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

  // Student: Reset password
  app.post('/api/auth/reset-password-with-token', (req, res) => {
    const { resetToken, newPassword } = req.body;

    if (!resetToken || !newPassword) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    connection.query(
      'SELECT user_id, reset_token_expiry FROM password_reset_requests WHERE reset_token = ? AND status = "approved"',
      [resetToken],
      (err, results) => {
        if (err) {
          console.error(err);
          return res.status(500).json({ error: 'Database error' });
        }

        if (!results || results.length === 0) {
          return res.status(400).json({ error: 'Invalid or expired token' });
        }

        const request = results[0];

        if (new Date() > new Date(request.reset_token_expiry)) {
          return res.status(400).json({ error: 'Token has expired' });
        }

        const bcrypt = require('bcrypt');
        bcrypt.hash(newPassword, 10, (err, hashedPassword) => {
          if (err) {
            console.error(err);
            return res.status(500).json({ error: 'Error processing password' });
          }

          connection.query(
            'UPDATE users SET password_hash = ? WHERE user_id = ?',
            [hashedPassword, request.user_id],
            (err) => {
              if (err) {
                console.error(err);
                return res.status(500).json({ error: 'Failed to reset password' });
              }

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
