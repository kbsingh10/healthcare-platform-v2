'use strict';

const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const { Pool, types } = require('pg');

// DATE -> 'YYYY-MM-DD' string, NUMERIC -> number (avoid JS Date / string surprises)
types.setTypeParser(1082, v => v);
types.setTypeParser(1700, v => parseFloat(v));

function createPool(databaseUrl) {
  return new Pool({ connectionString: databaseUrl, max: 10, idleTimeoutMillis: 30000 });
}

async function waitForDb(pool, attempts = 30) {
  for (let i = 1; i <= attempts; i++) {
    try { await pool.query('SELECT 1'); return; } catch (err) {
      if (i === attempts) throw err;
      console.log(`Waiting for database (${i}/${attempts}): ${err.message}`);
      await new Promise(r => setTimeout(r, 2000));
    }
  }
}

// Forward-only SQL migrations from ./migrations, guarded by an advisory lock.
async function migrate(pool) {
  const client = await pool.connect();
  try {
    await client.query('SELECT pg_advisory_lock(727274)');
    await client.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
      name TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT now())`);
    const dir = path.join(__dirname, '..', 'migrations');
    const files = fs.readdirSync(dir).filter(f => f.endsWith('.sql')).sort();
    const { rows } = await client.query('SELECT name FROM schema_migrations');
    const done = new Set(rows.map(r => r.name));
    for (const f of files) {
      if (done.has(f)) continue;
      console.log(`Applying migration ${f}`);
      await client.query('BEGIN');
      try {
        await client.query(fs.readFileSync(path.join(dir, f), 'utf8'));
        await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [f]);
        await client.query('COMMIT');
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      }
    }
  } finally {
    await client.query('SELECT pg_advisory_unlock(727274)').catch(() => {});
    client.release();
  }
}

// Fictional data only.
const DOCTORS = [
  ['Dr. Anita Sharma', 'Cardiology', 14, 1500, 'Available', ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'], ['09:00', '10:00', '11:00', '14:00', '15:00']],
  ['Dr. Rajesh Thapa', 'Neurology', 11, 1800, 'Available', ['Mon', 'Wed', 'Fri'], ['10:00', '11:00', '13:00', '14:00', '16:00']],
  ['Dr. Sunita Gurung', 'Pediatrics', 9, 1000, 'Available', ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], ['09:00', '10:00', '11:00', '12:00', '15:00']],
  ['Dr. Bikash Rai', 'Orthopedics', 16, 1600, 'Available', ['Tue', 'Thu', 'Sat'], ['09:30', '10:30', '11:30', '14:30', '15:30']],
  ['Dr. Mina Shrestha', 'Dermatology', 7, 1200, 'Available', ['Mon', 'Tue', 'Thu', 'Fri'], ['10:00', '11:00', '14:00', '15:00', '16:00']],
  ['Dr. Prakash Adhikari', 'General Medicine', 20, 800, 'Available', ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], ['08:00', '09:00', '10:00', '11:00', '12:00', '14:00']],
  ['Dr. Laxmi Karki', 'Gynecology', 12, 1400, 'Unavailable', ['Mon', 'Wed', 'Fri'], ['09:00', '10:00', '11:00', '13:00']],
  ['Dr. Hiroshi Tanaka', 'ENT', 10, 1300, 'Available', ['Tue', 'Wed', 'Thu'], ['09:00', '10:00', '14:00', '15:00']],
];

async function seed(pool, cfg) {
  const { rows } = await pool.query('SELECT COUNT(*)::int AS n FROM doctors');
  if (rows[0].n === 0) {
    for (const d of DOCTORS) {
      await pool.query(
        `INSERT INTO doctors (name, specialization, experience, consultation_fee, availability, available_days, time_slots)
         VALUES ($1,$2,$3,$4,$5,$6,$7)`, d);
    }
  }
  // First administrator comes from environment variables, never from source code.
  if (cfg.adminEmail && cfg.adminPassword) {
    const hash = await bcrypt.hash(cfg.adminPassword, 12);
    await pool.query(
      `INSERT INTO users (name, email, phone, password_hash, role)
       VALUES ('Administrator', $1, '0000000000', $2, 'admin')
       ON CONFLICT (lower(email)) DO NOTHING`, [cfg.adminEmail.trim(), hash]);
  }
}

module.exports = { createPool, waitForDb, migrate, seed };
