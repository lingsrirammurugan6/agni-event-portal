const express = require('express');
const session = require('express-session');
const mysql = require('mysql2');
const cors = require('cors');
require('dotenv').config();

const app = express();
app.set('trust proxy', 1);

const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  user: process.env.DB_USER || 'agni_user',
  password: process.env.DB_PASSWORD || '12345',
  database: process.env.DB_NAME || 'agni_event_db',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  enableKeepAlive: true,
  keepAliveInitialDelay: 0
});

pool.getConnection((err, conn) => {
  if (err) { console.error('❌ DB error:', err); process.exit(1); }
  console.log('✓ Database pool connected');
  conn.release();
});

app.use(cors({ origin: true, credentials: true }));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use(session({
  name: 'agni_session',
  secret: process.env.SESSION_SECRET || 'agni-secret-key',
  resave: false,
  saveUninitialized: false,
  rolling: true,
  cookie: {
    secure: true,
    httpOnly: true,
    sameSite: 'none',
    maxAge: 10 * 60 * 1000
  }
}));

console.log('Loading API routes...');
require('./api/auth')(app, pool);
require('./api/events')(app, pool);
require('./api/registrations')(app, pool);
require('./api/admin')(app, pool);
require('./api/student')(app, pool);
require('./api/guest-registration')(app, pool);
require('./api/quiz')(app, pool);
require('./api/forms')(app, pool);
console.log('✓ All routes loaded');

app.use((err, req, res, next) => {
  console.error('❌ Error:', err);
  res.status(500).json({ error: 'Internal server error' });
});
app.use((req, res) => {
  res.status(404).json({ error: 'Route not found' });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`✓ Server running on port ${PORT}`);
  console.log(`✓ Session timeout: 10 minutes`);
});
