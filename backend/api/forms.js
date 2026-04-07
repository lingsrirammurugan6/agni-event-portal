module.exports = (app, pool) => {
  console.log('Loading forms routes...');

  function adminOnly(req, res, next) {
    if (!req.session.userId || req.session.userType !== 'admin') return res.status(403).json({ error: 'Admin access required' });
    next();
  }
  function studentOnly(req, res, next) {
    if (!req.session.userId || req.session.userType !== 'student') return res.status(403).json({ error: 'Student login required' });
    next();
  }

  // ── ADMIN: GET ALL FORMS ──
  app.get('/api/admin/forms', adminOnly, (req, res) => {
    pool.query(
      `SELECT f.form_id, f.title, f.description, f.target_dept,
              f.is_active, f.allow_edit, f.created_at,
              (SELECT COUNT(*) FROM form_fields  WHERE form_id = f.form_id) AS field_count,
              (SELECT COUNT(*) FROM form_responses WHERE form_id = f.form_id) AS response_count
       FROM forms f ORDER BY f.created_at DESC`,
      (err, results) => {
        if (err) return res.status(500).json({ error: 'Database error' });
        console.log('✓ Forms fetched:', results.length);
        res.json({ success: true, data: results });
      }
    );
  });

  // ── ADMIN: GET SINGLE FORM WITH FIELDS ──
  app.get('/api/admin/forms/:id', adminOnly, async (req, res) => {
    try {
      const [forms] = await pool.promise().query('SELECT * FROM forms WHERE form_id=?', [req.params.id]);
      if (!forms.length) return res.status(404).json({ error: 'Form not found' });
      const [fields] = await pool.promise().query(
        'SELECT * FROM form_fields WHERE form_id=? ORDER BY field_order ASC', [req.params.id]
      );
      res.json({ success: true, data: { ...forms[0], fields } });
    } catch (err) { res.status(500).json({ error: err.message }); }
  });

  // ── ADMIN: CREATE FORM ──
  app.post('/api/admin/forms', adminOnly, async (req, res) => {
    const { title, description, target_dept, allow_edit, fields } = req.body;
    if (!title) return res.status(400).json({ error: 'Title required' });
    if (!fields || !fields.length) return res.status(400).json({ error: 'At least one field required' });
    try {
      const [result] = await pool.promise().query(
        'INSERT INTO forms (title, description, target_dept, allow_edit, created_by) VALUES (?,?,?,?,?)',
        [title, description || '', target_dept || 'ALL', allow_edit ? 1 : 0, req.session.userId]
      );
      const formId = result.insertId;
      for (let i = 0; i < fields.length; i++) {
        const f = fields[i];
        await pool.promise().query(
          'INSERT INTO form_fields (form_id, field_label, field_type, field_options, is_required, field_order) VALUES (?,?,?,?,?,?)',
          [formId, f.field_label, f.field_type, f.field_options || null, f.is_required ? 1 : 0, i + 1]
        );
      }
      console.log('✓ Form created:', formId);
      res.json({ success: true, form_id: formId });
    } catch (err) { console.error('❌ Create form error:', err); res.status(500).json({ error: err.message }); }
  });

  // ── ADMIN: UPDATE FORM ──
  app.put('/api/admin/forms/:id', adminOnly, async (req, res) => {
    const { title, description, target_dept, allow_edit, fields } = req.body;
    if (!title) return res.status(400).json({ error: 'Title required' });
    try {
      await pool.promise().query(
        'UPDATE forms SET title=?, description=?, target_dept=?, allow_edit=? WHERE form_id=?',
        [title, description || '', target_dept || 'ALL', allow_edit ? 1 : 0, req.params.id]
      );
      if (fields && fields.length) {
        await pool.promise().query('DELETE FROM form_fields WHERE form_id=?', [req.params.id]);
        for (let i = 0; i < fields.length; i++) {
          const f = fields[i];
          await pool.promise().query(
            'INSERT INTO form_fields (form_id, field_label, field_type, field_options, is_required, field_order) VALUES (?,?,?,?,?,?)',
            [req.params.id, f.field_label, f.field_type, f.field_options || null, f.is_required ? 1 : 0, i + 1]
          );
        }
      }
      console.log('✓ Form updated:', req.params.id);
      res.json({ success: true });
    } catch (err) { res.status(500).json({ error: err.message }); }
  });

  // ── ADMIN: TOGGLE ACTIVE ──
  app.post('/api/admin/forms/:id/toggle', adminOnly, (req, res) => {
    pool.query('UPDATE forms SET is_active = NOT is_active WHERE form_id=?', [req.params.id], (err) => {
      if (err) return res.status(500).json({ error: 'Database error' });
      res.json({ success: true });
    });
  });

  // ── ADMIN: DELETE FORM ──
  app.delete('/api/admin/forms/:id', adminOnly, (req, res) => {
    pool.query('DELETE FROM forms WHERE form_id=?', [req.params.id], (err, result) => {
      if (err) return res.status(500).json({ error: 'Database error' });
      if (result.affectedRows === 0) return res.status(404).json({ error: 'Not found' });
      console.log('✓ Form deleted:', req.params.id);
      res.json({ success: true });
    });
  });

  // ── ADMIN: GET RESPONSES FOR A FORM ──
  app.get('/api/admin/forms/:id/responses', adminOnly, async (req, res) => {
    try {
      const [fields] = await pool.promise().query(
        'SELECT * FROM form_fields WHERE form_id=? ORDER BY field_order ASC', [req.params.id]
      );
      const [responses] = await pool.promise().query(
        `SELECT fr.response_id, fr.user_id, fr.submitted_at, fr.updated_at,
                u.full_name, u.roll_number, u.department, u.phone_number, u.email
         FROM form_responses fr
         JOIN users u ON fr.user_id = u.user_id
         WHERE fr.form_id=?
         ORDER BY fr.submitted_at ASC`,
        [req.params.id]
      );
      for (const resp of responses) {
        const [answers] = await pool.promise().query(
          'SELECT field_id, answer_value FROM form_answers WHERE response_id=?', [resp.response_id]
        );
        resp.answers = {};
        for (const a of answers) resp.answers[a.field_id] = a.answer_value;
      }
      res.json({ success: true, fields, data: responses });
    } catch (err) { res.status(500).json({ error: err.message }); }
  });

  // ── STUDENT: GET MY ACTIVE FORMS (banners) ──
  app.get('/api/student/forms', studentOnly, async (req, res) => {
    try {
      const [profile] = await pool.promise().query(
        'SELECT department FROM users WHERE user_id=?', [req.session.userId]
      );
      const dept = profile.length ? profile[0].department : null;
      const [forms] = await pool.promise().query(
        `SELECT f.form_id, f.title, f.description, f.target_dept, f.allow_edit,
                (SELECT response_id FROM form_responses WHERE form_id=f.form_id AND user_id=? LIMIT 1) AS my_response_id,
                (SELECT submitted_at FROM form_responses WHERE form_id=f.form_id AND user_id=? LIMIT 1) AS my_submitted_at
         FROM forms f
         WHERE f.is_active = 1
           AND (f.target_dept = 'ALL' OR f.target_dept = ? OR f.target_dept = '')
         ORDER BY f.created_at DESC`,
        [req.session.userId, req.session.userId, dept]
      );
      res.json({ success: true, data: forms });
    } catch (err) { res.status(500).json({ error: err.message }); }
  });

  // ── STUDENT: GET SINGLE FORM WITH FIELDS + MY ANSWERS ──
  app.get('/api/student/forms/:id', studentOnly, async (req, res) => {
    try {
      const [forms] = await pool.promise().query(
        'SELECT * FROM forms WHERE form_id=? AND is_active=1', [req.params.id]
      );
      if (!forms.length) return res.status(404).json({ error: 'Form not found or inactive' });
      const [fields] = await pool.promise().query(
        'SELECT * FROM form_fields WHERE form_id=? ORDER BY field_order ASC', [req.params.id]
      );
      const [responses] = await pool.promise().query(
        'SELECT response_id FROM form_responses WHERE form_id=? AND user_id=?',
        [req.params.id, req.session.userId]
      );
      let myAnswers = {};
      if (responses.length) {
        const [answers] = await pool.promise().query(
          'SELECT field_id, answer_value FROM form_answers WHERE response_id=?', [responses[0].response_id]
        );
        for (const a of answers) myAnswers[a.field_id] = a.answer_value;
      }
      const [profile] = await pool.promise().query(
        'SELECT full_name, roll_number, department FROM users WHERE user_id=?', [req.session.userId]
      );
      res.json({
        success: true,
        data: { ...forms[0], fields },
        my_response_id: responses.length ? responses[0].response_id : null,
        my_answers: myAnswers,
        profile: profile[0]
      });
    } catch (err) { res.status(500).json({ error: err.message }); }
  });

  // ── STUDENT: SUBMIT / EDIT RESPONSE ──
  app.post('/api/student/forms/:id/submit', studentOnly, async (req, res) => {
    const { answers } = req.body;
    if (!answers) return res.status(400).json({ error: 'Answers required' });
    try {
      const [forms] = await pool.promise().query(
        'SELECT * FROM forms WHERE form_id=? AND is_active=1', [req.params.id]
      );
      if (!forms.length) return res.status(404).json({ error: 'Form not found or inactive' });

      const [existing] = await pool.promise().query(
        'SELECT response_id FROM form_responses WHERE form_id=? AND user_id=?',
        [req.params.id, req.session.userId]
      );

      let responseId;
      if (existing.length) {
        if (!forms[0].allow_edit) return res.status(400).json({ error: 'Editing not allowed for this form' });
        responseId = existing[0].response_id;
        await pool.promise().query(
          'UPDATE form_responses SET updated_at=NOW() WHERE response_id=?', [responseId]
        );
        await pool.promise().query('DELETE FROM form_answers WHERE response_id=?', [responseId]);
      } else {
        const [result] = await pool.promise().query(
          'INSERT INTO form_responses (form_id, user_id) VALUES (?,?)',
          [req.params.id, req.session.userId]
        );
        responseId = result.insertId;
      }

      for (const [fieldId, value] of Object.entries(answers)) {
        await pool.promise().query(
          'INSERT INTO form_answers (response_id, field_id, answer_value) VALUES (?,?,?)',
          [responseId, fieldId, value || '']
        );
      }
      console.log('✓ Form response saved. Form:', req.params.id, 'User:', req.session.userId);
      res.json({ success: true, response_id: responseId, is_edit: existing.length > 0 });
    } catch (err) { console.error('❌ Form submit error:', err); res.status(500).json({ error: err.message }); }
  });

  console.log('✓ Forms routes loaded');
};
