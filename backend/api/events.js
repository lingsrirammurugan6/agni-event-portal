module.exports = (app, pool) => {
  console.log('Loading events routes...');

  app.get('/api/events', (req, res) => {
    console.log('GET /api/events');
    pool.query(
      `SELECT e.event_id, e.event_name, e.event_description, e.event_date, e.event_time,
              e.venue, e.organizer, e.event_type, e.max_capacity, e.is_published, e.created_at,
              (SELECT COUNT(*) FROM registrations r WHERE r.event_id = e.event_id) AS registration_count
       FROM events e WHERE e.is_published = 1 ORDER BY e.event_date ASC`,
      (err, results) => {
        if (err) return res.status(500).json({ error: 'Database error' });
        const data = results.map(ev => ({
          ...ev,
          event_date: ev.event_date.toISOString().split('T')[0],
          event_time: ev.event_time.toString().substring(0, 5)
        }));
        console.log('✓ Events formatted:', data.length);
        res.json({ success: true, data });
      }
    );
  });

  app.get('/api/events/:id', (req, res) => {
    pool.query(
      'SELECT * FROM events WHERE event_id = ? AND is_published = 1',
      [req.params.id],
      (err, results) => {
        if (err) return res.status(500).json({ error: 'Database error' });
        if (!results.length) return res.status(404).json({ error: 'Event not found' });
        const ev = results[0];
        res.json({ success: true, data: { ...ev, event_date: ev.event_date.toISOString().split('T')[0], event_time: ev.event_time.toString().substring(0, 5) } });
      }
    );
  });

  app.get('/api/admin/events', (req, res) => {
    if (!req.session.userId || req.session.userType !== 'admin') return res.status(403).json({ error: 'Admin access required' });
    pool.query(
      `SELECT e.event_id, e.event_name, e.event_description, e.event_date, e.event_time,
              e.venue, e.organizer, e.event_type, e.max_capacity, e.is_published, e.created_at,
              (SELECT COUNT(*) FROM registrations r WHERE r.event_id = e.event_id) AS registration_count
       FROM events e ORDER BY e.event_date DESC`,
      (err, results) => {
        if (err) return res.status(500).json({ error: 'Database error' });
        const data = results.map(ev => ({
          ...ev,
          event_date: ev.event_date.toISOString().split('T')[0],
          event_time: ev.event_time.toString().substring(0, 5)
        }));
        console.log('✓ Admin events fetched:', data.length);
        res.json({ success: true, data });
      }
    );
  });

  app.post('/api/admin/events/:id/toggle-publish', (req, res) => {
    if (!req.session.userId || req.session.userType !== 'admin') return res.status(403).json({ error: 'Admin access required' });
    pool.query('UPDATE events SET is_published = NOT is_published WHERE event_id = ?', [req.params.id], (err, result) => {
      if (err) return res.status(500).json({ error: 'Database error' });
      if (result.affectedRows === 0) return res.status(404).json({ error: 'Event not found' });
      res.json({ success: true });
    });
  });
};
