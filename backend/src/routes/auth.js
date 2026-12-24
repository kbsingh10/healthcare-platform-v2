'use strict';

const express = require('express');
const bcrypt = require('bcryptjs');
const rateLimit = require('express-rate-limit');
const { signToken, requireAuth } = require('../auth');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^[+()\-\d\s]{7,20}$/;
// Real hash so unknown-email logins cost the same as wrong-password logins.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password-1', 12);

const publicUser = u => ({ id: u.id, name: u.name, email: u.email, phone: u.phone, role: u.role });

module.exports = function authRoutes({ pool, cfg, metrics }) {
  const r = express.Router();
  const limiter = rateLimit({
    windowMs: 15 * 60 * 1000, limit: 20, standardHeaders: true, legacyHeaders: false,
    skip: () => cfg.env === 'test',
    message: { error: 'Too many attempts. Please try again later.' },
  });

  r.post('/register', limiter, async (req, res) => {
    const b = req.body || {};
    const name = String(b.name || '').trim();
    const email = String(b.email || '').trim();
    const phone = String(b.phone || '').trim();
    const password = String(b.password || '');
    const errors = {};
    if (name.length < 2 || name.length > 100) errors.name = 'Name must be 2-100 characters';
    if (!EMAIL_RE.test(email) || email.length > 120) errors.email = 'A valid email address is required';
    if (!PHONE_RE.test(phone)) errors.phone = 'A valid phone number is required';
    if (password.length < 8 || password.length > 72 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
      errors.password = 'Password must be 8-72 characters and contain a letter and a number';
    }
    if (Object.keys(errors).length) return res.status(400).json({ error: 'Validation failed', details: errors });

    const hash = await bcrypt.hash(password, 12);
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const { rows } = await client.query(
        `INSERT INTO users (name, email, phone, password_hash, role) VALUES ($1,$2,$3,$4,'patient') RETURNING *`,
        [name, email, phone, hash]);
      await client.query('INSERT INTO patients (user_id, name, email, phone) VALUES ($1,$2,$3,$4)',
        [rows[0].id, name, email, phone]);
      await client.query('COMMIT');
      metrics.registrations.inc();
      res.status(201).json({ token: signToken(rows[0], cfg), user: publicUser(rows[0]) });
    } catch (err) {
      await client.query('ROLLBACK');
      if (err.code === '23505') {
        return res.status(409).json({ error: 'An account with this email already exists', details: { email: 'Email already registered' } });
      }
      throw err;
    } finally {
      client.release();
    }
  });

  r.post('/login', limiter, async (req, res) => {
    const email = String((req.body || {}).email || '').trim();
    const password = String((req.body || {}).password || '');
    const { rows } = await pool.query('SELECT * FROM users WHERE lower(email) = lower($1)', [email]);
    // Same work and same message whether the email exists or not.
    const ok = rows[0]
      ? await bcrypt.compare(password, rows[0].password_hash)
      : (await bcrypt.compare(password, DUMMY_HASH), false);
    if (!ok) {
      metrics.logins.inc({ result: 'failed' });
      return res.status(401).json({ error: 'Invalid email or password' });
    }
    metrics.logins.inc({ result: 'ok' });
    res.json({ token: signToken(rows[0], cfg), user: publicUser(rows[0]) });
  });

  r.get('/me', requireAuth, async (req, res) => {
    const { rows } = await pool.query('SELECT * FROM users WHERE id = $1', [req.user.id]);
    if (!rows[0]) return res.status(401).json({ error: 'Account no longer exists' });
    res.json({ user: publicUser(rows[0]) });
  });

  return r;
};
