module.exports = (app, pool) => {
  console.log('Loading quiz routes...');

  function adminOnly(req, res, next) {
    if (!req.session.userId || req.session.userType !== 'admin') {
      return res.status(403).json({ error: 'Admin access required' });
    }
    next();
  }

  function studentOnly(req, res, next) {
    if (!req.session.userId || req.session.userType !== 'student') {
      return res.status(403).json({ error: 'Student login required' });
    }
    next();
  }

  // =============================================
  // ADMIN — QUIZ CRUD
  // =============================================

  app.get('/api/admin/quizzes', adminOnly, (req, res) => {
    pool.query(
      `SELECT q.quiz_id, q.title, q.description, q.time_limit_mins,
              q.total_marks, q.pass_marks, q.is_published, q.created_at,
              (SELECT COUNT(*) FROM questions WHERE quiz_id = q.quiz_id) AS question_count,
              (SELECT COUNT(*) FROM quiz_attempts WHERE quiz_id = q.quiz_id AND status = 'submitted') AS attempt_count
       FROM quizzes q ORDER BY q.created_at DESC`,
      (err, results) => {
        if (err) { console.error('❌ Quizzes error:', err); return res.status(500).json({ error: 'Database error' }); }
        console.log('✓ Quizzes fetched:', results.length);
        res.json({ success: true, data: results });
      }
    );
  });

  app.get('/api/admin/quizzes/:id', adminOnly, async (req, res) => {
    try {
      const [quizzes] = await pool.promise().query('SELECT * FROM quizzes WHERE quiz_id = ?', [req.params.id]);
      if (!quizzes.length) return res.status(404).json({ error: 'Quiz not found' });
      const quiz = quizzes[0];
      const [questions] = await pool.promise().query(
        'SELECT * FROM questions WHERE quiz_id = ? ORDER BY question_order ASC', [req.params.id]
      );
      for (const q of questions) {
        const [opts] = await pool.promise().query(
          'SELECT * FROM options WHERE question_id = ? ORDER BY option_order ASC', [q.question_id]
        );
        q.options = opts;
      }
      quiz.questions = questions;
      res.json({ success: true, data: quiz });
    } catch (err) { res.status(500).json({ error: err.message }); }
  });

  app.post('/api/admin/quizzes', adminOnly, (req, res) => {
    const title          = req.body.title || '';
    const description    = req.body.description || '';
    const time_limit     = parseInt(req.body.time_limit_mins) || 30;
    const pass_marks     = parseInt(req.body.pass_marks) || 0;
    const created_by     = req.session.userId;

    if (!title.trim()) return res.status(400).json({ error: 'Title required' });

    pool.query(
      'INSERT INTO quizzes (title, description, time_limit_mins, pass_marks, created_by) VALUES (?, ?, ?, ?, ?)',
      [title.trim(), description, time_limit, pass_marks, created_by],
      (err, result) => {
        if (err) { console.error('❌ Create quiz error:', err); return res.status(500).json({ error: 'Database error' }); }
        console.log('✓ Quiz created:', result.insertId);
        res.json({ success: true, quiz_id: result.insertId });
      }
    );
  });

  app.put('/api/admin/quizzes/:id', adminOnly, (req, res) => {
    const title       = req.body.title || '';
    const description = req.body.description || '';
    const time_limit  = parseInt(req.body.time_limit_mins) || 30;
    const pass_marks  = parseInt(req.body.pass_marks) || 0;

    if (!title.trim()) return res.status(400).json({ error: 'Title required' });

    pool.query(
      'UPDATE quizzes SET title=?, description=?, time_limit_mins=?, pass_marks=? WHERE quiz_id=?',
      [title.trim(), description, time_limit, pass_marks, req.params.id],
      (err) => {
        if (err) { console.error('❌ Update quiz error:', err); return res.status(500).json({ error: 'Database error' }); }
        console.log('✓ Quiz updated:', req.params.id);
        res.json({ success: true });
      }
    );
  });

  app.post('/api/admin/quizzes/:id/toggle-publish', adminOnly, async (req, res) => {
    try {
      const [quizzes] = await pool.promise().query('SELECT quiz_id, is_published FROM quizzes WHERE quiz_id=?', [req.params.id]);
      if (!quizzes.length) return res.status(404).json({ error: 'Quiz not found' });
      const [qCount] = await pool.promise().query('SELECT COUNT(*) AS cnt FROM questions WHERE quiz_id=?', [req.params.id]);
      if (!quizzes[0].is_published && qCount[0].cnt === 0) {
        return res.status(400).json({ error: 'Add at least one question before publishing' });
      }
      await pool.promise().query('UPDATE quizzes SET is_published = NOT is_published WHERE quiz_id=?', [req.params.id]);
      console.log('✓ Quiz publish toggled:', req.params.id);
      res.json({ success: true });
    } catch (err) { res.status(500).json({ error: err.message }); }
  });

  app.delete('/api/admin/quizzes/:id', adminOnly, (req, res) => {
    pool.query('DELETE FROM quizzes WHERE quiz_id=?', [req.params.id], (err, result) => {
      if (err) return res.status(500).json({ error: 'Database error' });
      if (result.affectedRows === 0) return res.status(404).json({ error: 'Not found' });
      console.log('✓ Quiz deleted:', req.params.id);
      res.json({ success: true });
    });
  });

  // =============================================
  // ADMIN — QUESTION MANAGEMENT
  // =============================================

  app.post('/api/admin/quizzes/:id/questions', adminOnly, async (req, res) => {
    const question_text = req.body.question_text || '';
    const marks         = parseInt(req.body.marks) || 1;
    const options       = req.body.options || [];

    if (!question_text.trim()) return res.status(400).json({ error: 'Question text required' });
    if (options.length < 2)    return res.status(400).json({ error: 'At least 2 options required' });
    const correctCount = options.filter(o => o.is_correct).length;
    if (correctCount !== 1)    return res.status(400).json({ error: 'Exactly one correct answer required' });

    try {
      const [countRes] = await pool.promise().query('SELECT COUNT(*) AS cnt FROM questions WHERE quiz_id=?', [req.params.id]);
      const order = countRes[0].cnt + 1;
      const [qResult] = await pool.promise().query(
        'INSERT INTO questions (quiz_id, question_text, question_order, marks) VALUES (?,?,?,?)',
        [req.params.id, question_text.trim(), order, marks]
      );
      const qId = qResult.insertId;
      for (let i = 0; i < options.length; i++) {
        await pool.promise().query(
          'INSERT INTO options (question_id, option_text, is_correct, option_order) VALUES (?,?,?,?)',
          [qId, options[i].option_text, options[i].is_correct ? 1 : 0, i + 1]
        );
      }
      await pool.promise().query(
        'UPDATE quizzes SET total_marks = (SELECT COALESCE(SUM(marks),0) FROM questions WHERE quiz_id=?) WHERE quiz_id=?',
        [req.params.id, req.params.id]
      );
      console.log('✓ Question added:', qId);
      res.json({ success: true, question_id: qId });
    } catch (err) { console.error('❌ Add question error:', err); res.status(500).json({ error: err.message }); }
  });

  app.put('/api/admin/questions/:qid', adminOnly, async (req, res) => {
    const question_text = req.body.question_text || '';
    const marks         = parseInt(req.body.marks) || 1;
    const options       = req.body.options || [];

    if (!question_text.trim()) return res.status(400).json({ error: 'Question text required' });
    if (options.length < 2)    return res.status(400).json({ error: 'At least 2 options required' });
    const correctCount = options.filter(o => o.is_correct).length;
    if (correctCount !== 1)    return res.status(400).json({ error: 'Exactly one correct answer required' });

    try {
      await pool.promise().query(
        'UPDATE questions SET question_text=?, marks=? WHERE question_id=?',
        [question_text.trim(), marks, req.params.qid]
      );
      await pool.promise().query('DELETE FROM options WHERE question_id=?', [req.params.qid]);
      for (let i = 0; i < options.length; i++) {
        await pool.promise().query(
          'INSERT INTO options (question_id, option_text, is_correct, option_order) VALUES (?,?,?,?)',
          [req.params.qid, options[i].option_text, options[i].is_correct ? 1 : 0, i + 1]
        );
      }
      const [qRow] = await pool.promise().query('SELECT quiz_id FROM questions WHERE question_id=?', [req.params.qid]);
      if (qRow.length) {
        await pool.promise().query(
          'UPDATE quizzes SET total_marks = (SELECT COALESCE(SUM(marks),0) FROM questions WHERE quiz_id=?) WHERE quiz_id=?',
          [qRow[0].quiz_id, qRow[0].quiz_id]
        );
      }
      console.log('✓ Question updated:', req.params.qid);
      res.json({ success: true });
    } catch (err) { res.status(500).json({ error: err.message }); }
  });

  app.delete('/api/admin/questions/:qid', adminOnly, async (req, res) => {
    try {
      const [qRow] = await pool.promise().query('SELECT quiz_id FROM questions WHERE question_id=?', [req.params.qid]);
      await pool.promise().query('DELETE FROM questions WHERE question_id=?', [req.params.qid]);
      if (qRow.length) {
        await pool.promise().query(
          'UPDATE quizzes SET total_marks = (SELECT COALESCE(SUM(marks),0) FROM questions WHERE quiz_id=?) WHERE quiz_id=?',
          [qRow[0].quiz_id, qRow[0].quiz_id]
        );
      }
      console.log('✓ Question deleted:', req.params.qid);
      res.json({ success: true });
    } catch (err) { res.status(500).json({ error: err.message }); }
  });

  // =============================================
  // ADMIN — RESULTS
  // =============================================

  app.get('/api/admin/quizzes/:id/results', adminOnly, (req, res) => {
    pool.query(
      `SELECT qa.attempt_id, qa.score, qa.total_marks, qa.time_taken_secs,
              qa.submitted_at, qa.status,
              u.full_name, u.roll_number, u.department,
              q.pass_marks
       FROM quiz_attempts qa
       JOIN users u ON qa.user_id = u.user_id
       JOIN quizzes q ON qa.quiz_id = q.quiz_id
       WHERE qa.quiz_id = ? AND qa.status = 'submitted'
       ORDER BY qa.score DESC, qa.time_taken_secs ASC`,
      [req.params.id],
      (err, results) => {
        if (err) return res.status(500).json({ error: 'Database error' });
        res.json({ success: true, data: results });
      }
    );
  });

  // =============================================
  // STUDENT — BROWSE & TAKE QUIZ
  // =============================================

  app.get('/api/student/quizzes', studentOnly, (req, res) => {
    const userId = req.session.userId;
    pool.query(
      `SELECT q.quiz_id, q.title, q.description, q.time_limit_mins,
              q.total_marks, q.pass_marks,
              (SELECT COUNT(*) FROM questions WHERE quiz_id = q.quiz_id) AS question_count,
              (SELECT attempt_id FROM quiz_attempts WHERE quiz_id = q.quiz_id AND user_id = ? LIMIT 1) AS my_attempt_id,
              (SELECT status FROM quiz_attempts WHERE quiz_id = q.quiz_id AND user_id = ? LIMIT 1) AS my_status,
              (SELECT score FROM quiz_attempts WHERE quiz_id = q.quiz_id AND user_id = ? AND status = 'submitted' LIMIT 1) AS my_score
       FROM quizzes q WHERE q.is_published = 1 ORDER BY q.created_at DESC`,
      [userId, userId, userId],
      (err, results) => {
        if (err) { console.error('❌ Student quizzes error:', err); return res.status(500).json({ error: 'Database error' }); }
        console.log('✓ Student quizzes fetched:', results.length);
        res.json({ success: true, data: results });
      }
    );
  });

  app.post('/api/student/quizzes/:id/start', studentOnly, async (req, res) => {
    try {
      const quizId = req.params.id;
      const userId = req.session.userId;
      const [quizzes] = await pool.promise().query(
        'SELECT * FROM quizzes WHERE quiz_id=? AND is_published=1', [quizId]
      );
      if (!quizzes.length) return res.status(404).json({ error: 'Quiz not found or not published' });
      const [existing] = await pool.promise().query(
        'SELECT attempt_id, status FROM quiz_attempts WHERE quiz_id=? AND user_id=?', [quizId, userId]
      );
      if (existing.length > 0) {
        if (existing[0].status === 'submitted') {
          return res.status(400).json({ error: 'You have already completed this quiz', attempted: true, attempt_id: existing[0].attempt_id });
        }
        return res.json({ success: true, attempt_id: existing[0].attempt_id, resumed: true });
      }
      const [countRes] = await pool.promise().query('SELECT COUNT(*) AS cnt FROM questions WHERE quiz_id=?', [quizId]);
      if (countRes[0].cnt === 0) return res.status(400).json({ error: 'Quiz has no questions' });
      const [result] = await pool.promise().query(
        'INSERT INTO quiz_attempts (quiz_id, user_id, total_marks, status) VALUES (?,?,?,?)',
        [quizId, userId, quizzes[0].total_marks, 'in_progress']
      );
      console.log('✓ Quiz attempt started:', result.insertId);
      res.json({ success: true, attempt_id: result.insertId, resumed: false });
    } catch (err) { res.status(500).json({ error: err.message }); }
  });

  app.get('/api/student/attempts/:attemptId/questions', studentOnly, async (req, res) => {
    try {
      const [attempts] = await pool.promise().query(
        'SELECT * FROM quiz_attempts WHERE attempt_id=? AND user_id=?',
        [req.params.attemptId, req.session.userId]
      );
      if (!attempts.length) return res.status(403).json({ error: 'Attempt not found' });
      const attempt = attempts[0];
      const [quiz] = await pool.promise().query('SELECT * FROM quizzes WHERE quiz_id=?', [attempt.quiz_id]);
      const [questions] = await pool.promise().query(
        'SELECT question_id, question_text, question_order, marks FROM questions WHERE quiz_id=? ORDER BY question_order ASC',
        [attempt.quiz_id]
      );
      for (const q of questions) {
        const [opts] = await pool.promise().query(
          'SELECT option_id, option_text, option_order FROM options WHERE question_id=? ORDER BY option_order ASC',
          [q.question_id]
        );
        q.options = opts;
        const [saved] = await pool.promise().query(
          'SELECT selected_option_id FROM attempt_answers WHERE attempt_id=? AND question_id=?',
          [req.params.attemptId, q.question_id]
        );
        q.saved_answer = saved.length ? saved[0].selected_option_id : null;
      }
      const timeElapsed = Math.floor((Date.now() - new Date(attempt.started_at).getTime()) / 1000);
      const timeLimit = quiz[0].time_limit_mins * 60;
      const timeRemaining = Math.max(0, timeLimit - timeElapsed);
      res.json({
        success: true,
        data: { attempt, quiz: quiz[0], questions, time_remaining: timeRemaining, time_limit_secs: timeLimit }
      });
    } catch (err) { res.status(500).json({ error: err.message }); }
  });

  app.post('/api/student/attempts/:attemptId/answer', studentOnly, async (req, res) => {
    try {
      const question_id = req.body.question_id;
      const option_id   = req.body.option_id;
      const [attempts] = await pool.promise().query(
        'SELECT * FROM quiz_attempts WHERE attempt_id=? AND user_id=? AND status=?',
        [req.params.attemptId, req.session.userId, 'in_progress']
      );
      if (!attempts.length) return res.status(403).json({ error: 'Invalid attempt' });
      const [correct] = await pool.promise().query('SELECT is_correct FROM options WHERE option_id=?', [option_id]);
      const isCorrect = correct.length && correct[0].is_correct ? 1 : 0;
      await pool.promise().query(
        `INSERT INTO attempt_answers (attempt_id, question_id, selected_option_id, is_correct)
         VALUES (?,?,?,?)
         ON DUPLICATE KEY UPDATE selected_option_id=?, is_correct=?`,
        [req.params.attemptId, question_id, option_id, isCorrect, option_id, isCorrect]
      );
      res.json({ success: true });
    } catch (err) { res.status(500).json({ error: err.message }); }
  });

  app.post('/api/student/attempts/:attemptId/submit', studentOnly, async (req, res) => {
    try {
      const [attempts] = await pool.promise().query(
        'SELECT * FROM quiz_attempts WHERE attempt_id=? AND user_id=?',
        [req.params.attemptId, req.session.userId]
      );
      if (!attempts.length) return res.status(403).json({ error: 'Attempt not found' });
      const attempt = attempts[0];
      if (attempt.status === 'submitted') {
        return res.json({ success: true, already_submitted: true, score: attempt.score, total_marks: attempt.total_marks });
      }
      const [answers] = await pool.promise().query(
        `SELECT aa.is_correct, q.marks FROM attempt_answers aa
         JOIN questions q ON aa.question_id = q.question_id
         WHERE aa.attempt_id=?`,
        [req.params.attemptId]
      );
      let score = 0;
      for (const a of answers) { if (a.is_correct) score += a.marks; }
      const timeTaken = Math.floor((Date.now() - new Date(attempt.started_at).getTime()) / 1000);
      await pool.promise().query(
        'UPDATE quiz_attempts SET status=?, score=?, submitted_at=NOW(), time_taken_secs=? WHERE attempt_id=?',
        ['submitted', score, timeTaken, req.params.attemptId]
      );
      const [quiz] = await pool.promise().query('SELECT title, total_marks, pass_marks FROM quizzes WHERE quiz_id=?', [attempt.quiz_id]);
      console.log('✓ Quiz submitted. Attempt:', req.params.attemptId, 'Score:', score);
      res.json({
        success: true, score,
        total_marks:  attempt.total_marks || quiz[0].total_marks,
        pass_marks:   quiz[0].pass_marks,
        time_taken_secs: timeTaken,
        quiz_title:   quiz[0].title
      });
    } catch (err) { res.status(500).json({ error: err.message }); }
  });

  app.get('/api/student/attempts/:attemptId/result', studentOnly, async (req, res) => {
    try {
      const [attempts] = await pool.promise().query(
        'SELECT * FROM quiz_attempts WHERE attempt_id=? AND user_id=?',
        [req.params.attemptId, req.session.userId]
      );
      if (!attempts.length) return res.status(403).json({ error: 'Not found' });
      const attempt = attempts[0];
      if (attempt.status !== 'submitted') return res.status(400).json({ error: 'Quiz not yet submitted' });
      const [quiz] = await pool.promise().query('SELECT * FROM quizzes WHERE quiz_id=?', [attempt.quiz_id]);
      const [questions] = await pool.promise().query(
        'SELECT * FROM questions WHERE quiz_id=? ORDER BY question_order ASC', [attempt.quiz_id]
      );
      for (const q of questions) {
        const [opts] = await pool.promise().query(
          'SELECT * FROM options WHERE question_id=? ORDER BY option_order ASC', [q.question_id]
        );
        q.options = opts;
        const [ans] = await pool.promise().query(
          'SELECT selected_option_id, is_correct FROM attempt_answers WHERE attempt_id=? AND question_id=?',
          [req.params.attemptId, q.question_id]
        );
        q.selected_option_id = ans.length ? ans[0].selected_option_id : null;
        q.answered_correctly  = ans.length ? ans[0].is_correct : 0;
      }
      res.json({ success: true, data: { attempt, quiz: quiz[0], questions } });
    } catch (err) { res.status(500).json({ error: err.message }); }
  });

  app.get('/api/student/quiz-history', studentOnly, (req, res) => {
    pool.query(
      `SELECT qa.attempt_id, qa.score, qa.total_marks, qa.time_taken_secs,
              qa.submitted_at, qa.status, q.title, q.quiz_id, q.pass_marks
       FROM quiz_attempts qa
       JOIN quizzes q ON qa.quiz_id = q.quiz_id
       WHERE qa.user_id = ? ORDER BY qa.submitted_at DESC`,
      [req.session.userId],
      (err, results) => {
        if (err) return res.status(500).json({ error: 'Database error' });
        res.json({ success: true, data: results });
      }
    );
  });

  // =============================================
  // LEADERBOARD
  // =============================================
  app.get('/api/quizzes/:id/leaderboard', async (req, res) => {
    if (!req.session.userId) return res.status(403).json({ error: 'Login required' });
    try {
      const [results] = await pool.promise().query(
        `SELECT
          ROW_NUMBER() OVER (ORDER BY qa.score DESC, qa.time_taken_secs ASC) AS rank_pos,
          u.full_name, u.roll_number, u.department,
          qa.score, qa.total_marks, qa.time_taken_secs, qa.submitted_at, qa.user_id
         FROM quiz_attempts qa
         JOIN users u ON qa.user_id = u.user_id
         WHERE qa.quiz_id = ? AND qa.status = 'submitted'
         ORDER BY qa.score DESC, qa.time_taken_secs ASC
         LIMIT 100`,
        [req.params.id]
      );
      const total = results.length;
      const data = results.map(r => ({ ...r, is_me: r.user_id === req.session.userId }));
      const myEntry = data.find(r => r.is_me);
      const myRank = myEntry ? parseInt(myEntry.rank_pos) : null;
      res.json({ success: true, data: data.slice(0, 50), total_participants: total, my_rank: myRank });
    } catch(err) { res.status(500).json({ error: err.message }); }
  });

  console.log('✓ Quiz routes loaded');
};
