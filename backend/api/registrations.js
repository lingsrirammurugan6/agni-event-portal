const bcrypt = require('bcrypt');

module.exports = (app, pool) => {
  console.log('Loading registrations routes...');

  // =====================
  // GENERATE REGISTRATION TOKEN
  // Format: REG-[EVENTNAME]-001
  // =====================
  function generateToken(eventName, count) {
    const clean = eventName
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '')
      .substring(0, 12);
    const num = String(count).padStart(3, '0');
    return `REG-${clean}-${num}`;
  }

  function getNextSerialAndCount(eventId, callback) {
    pool.query(
      'SELECT COALESCE(MAX(serial_number), 0) + 1 as next_serial FROM registrations',
      (err, serialRes) => {
        if (err) return callback(err);
        const nextSerial = serialRes[0].next_serial;

        pool.query(
          'SELECT COALESCE(MAX(registration_count), 0) + 1 as next_count FROM registrations WHERE event_id = ?',
          [eventId],
          (err, countRes) => {
            if (err) return callback(err);
            callback(null, nextSerial, countRes[0].next_count);
          }
        );
      }
    );
  }

  // =====================
  // REGISTER FOR EVENT (Student)
  // =====================
  app.post('/api/registrations', (req, res) => {
    console.log('POST /api/registrations');

    if (!req.session.userId || req.session.userType !== 'student') {
      return res.status(403).json({ error: 'Student login required' });
    }

    const { eventId } = req.body;
    if (!eventId) return res.status(400).json({ error: 'Event ID required' });

    // Check already registered
    pool.query(
      'SELECT registration_id FROM registrations WHERE event_id = ? AND user_id = ?',
      [eventId, req.session.userId],
      (err, existing) => {
        if (err) return res.status(500).json({ error: 'Database error' });
        if (existing && existing.length > 0) {
          return res.status(400).json({ error: 'Already registered for this event' });
        }

        // Get event name for token
        pool.query(
          'SELECT event_name FROM events WHERE event_id = ?',
          [eventId],
          (err, evResults) => {
            if (err) return res.status(500).json({ error: 'Database error' });
            if (!evResults || evResults.length === 0) {
              return res.status(404).json({ error: 'Event not found' });
            }

            const eventName = evResults[0].event_name;

            getNextSerialAndCount(eventId, (err, nextSerial, nextCount) => {
              if (err) return res.status(500).json({ error: 'Database error' });

              const token = generateToken(eventName, nextCount);

              pool.query(
                `INSERT INTO registrations
                  (event_id, user_id, serial_number, registration_count,
                   registration_token, event_name_cache, registration_type, registered_at)
                 VALUES (?, ?, ?, ?, ?, ?, 'student', NOW())`,
                [eventId, req.session.userId, nextSerial, nextCount, token, eventName],
                (err) => {
                  if (err) {
                    console.error('❌ Registration error:', err);
                    return res.status(500).json({ error: 'Registration failed' });
                  }
                  console.log('✓ Student registered. Token:', token);
                  res.json({ success: true, message: 'Registered successfully', token });
                }
              );
            });
          }
        );
      }
    );
  });

  // =====================
  // GET MY REGISTRATIONS (Student)
  // =====================
  app.get('/api/registrations/my', (req, res) => {
    console.log('GET /api/registrations/my');

    if (!req.session.userId || req.session.userType !== 'student') {
      return res.status(403).json({ error: 'Student login required' });
    }

    pool.query(
      `SELECT
        e.event_id, e.event_name, e.event_date,
        e.event_time, e.venue,
        r.registered_at, r.registration_token, r.attended
       FROM registrations r
       JOIN events e ON r.event_id = e.event_id
       WHERE r.user_id = ?
       ORDER BY e.event_date ASC`,
      [req.session.userId],
      (err, results) => {
        if (err) return res.status(500).json({ error: 'Database error' });

        const data = results.map(ev => ({
          ...ev,
          event_date: ev.event_date.toISOString().split('T')[0],
          event_time: ev.event_time.toString().substring(0, 5)
        }));

        console.log('✓ My registrations:', data.length);
        res.json({ success: true, data });
      }
    );
  });

  // =====================
  // UNREGISTER FROM EVENT (Student)
  // =====================
  app.delete('/api/registrations/:eventId', (req, res) => {
    console.log('DELETE /api/registrations/:eventId');

    if (!req.session.userId || req.session.userType !== 'student') {
      return res.status(403).json({ error: 'Student login required' });
    }

    const { eventId } = req.params;

    pool.query(
      'DELETE FROM registrations WHERE event_id = ? AND user_id = ?',
      [eventId, req.session.userId],
      (err, result) => {
        if (err) return res.status(500).json({ error: 'Unregistration failed' });
        if (result.affectedRows === 0) {
          return res.status(404).json({ error: 'Registration not found' });
        }
        console.log('✓ Unregistered from event:', eventId);
        res.json({ success: true, message: 'Unregistered successfully' });
      }
    );
  });

  // =====================
  // GUEST REGISTRATION (with token)
  // =====================
  app.post('/api/registrations/guest', (req, res) => {
    console.log('POST /api/registrations/guest');

    const { eventId, guest_name, guest_email, guest_phone, guest_college, guest_department } = req.body;

    if (!eventId || !guest_name || !guest_email || !guest_phone || !guest_college || !guest_department) {
      return res.status(400).json({ error: 'All fields are required' });
    }

    // Validate phone
    if (!/^\d{10}$/.test(guest_phone)) {
      return res.status(400).json({ error: 'Phone must be 10 digits' });
    }

    pool.query(
      'SELECT event_name FROM events WHERE event_id = ? AND is_published = 1',
      [eventId],
      (err, evResults) => {
        if (err) return res.status(500).json({ error: 'Database error' });
        if (!evResults || evResults.length === 0) {
          return res.status(404).json({ error: 'Event not found' });
        }

        const eventName = evResults[0].event_name;

        getNextSerialAndCount(eventId, (err, nextSerial, nextCount) => {
          if (err) return res.status(500).json({ error: 'Database error' });

          const token = generateToken(eventName, nextCount);

          pool.query(
            `INSERT INTO registrations
              (event_id, serial_number, registration_count, registration_token,
               event_name_cache, guest_name, guest_email, guest_phone,
               guest_college, guest_department, registration_type, registered_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'guest', NOW())`,
            [eventId, nextSerial, nextCount, token, eventName,
             guest_name, guest_email, guest_phone, guest_college, guest_department],
            (err) => {
              if (err) {
                console.error('❌ Guest registration error:', err);
                return res.status(500).json({ error: 'Registration failed' });
              }
              console.log('✓ Guest registered. Token:', token);
              res.json({
                success: true,
                message: 'Registration successful',
                token,
                registrationNumber: nextCount,
                eventName
              });
            }
          );
        });
      }
    );
  });
};
