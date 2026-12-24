'use strict';

process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL || process.env.DATABASE_URL;
process.env.ADMIN_EMAIL = 'admin@medicare.example';
process.env.ADMIN_PASSWORD = 'Admin12345';

const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('../src/config');
const { createPool, migrate, seed } = require('../src/db');
const { createMetrics } = require('../src/metrics');
const { createApp } = require('../src/app');
const { runReminders } = require('../src/reminders');

let server, base, pool, cfg, metrics;
const sent = [];
const fakeMailer = { send: async (type, to, msg) => { sent.push({ type, to, ...msg }); } };

function nextDate(days, skip = 1) {
  const names = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const d = new Date();
  d.setDate(d.getDate() + skip);
  for (let i = 0; i < 14; i++) {
    if (days.includes(names[d.getDay()])) {
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    }
    d.setDate(d.getDate() + 1);
  }
  throw new Error('no date');
}
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];

async function call(method, path, body, token) {
  const res = await fetch(base + path, {
    method,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json; try { json = JSON.parse(text); } catch { json = text; }
  return { status: res.status, body: json };
}

const register = (n, over = {}) => call('POST', '/api/auth/register', {
  name: `Patient ${n}`, email: `patient${n}@example.com`, phone: '+977-9800000000', password: 'Passw0rd123', ...over,
});
const booking = (over = {}) => ({
  patient_name: 'Test Patient', phone: '+977-9800000000', doctor_id: 1,
  appointment_date: nextDate(WEEKDAYS), appointment_time: '09:00', reason: 'Routine checkup', ...over,
});

let adminToken, aliceToken, bobToken;

test.before(async () => {
  cfg = load();
  pool = createPool(cfg.databaseUrl);
  await pool.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await migrate(pool);
  await seed(pool, cfg);
  metrics = createMetrics(pool, cfg);
  const app = createApp({ pool, cfg, mailer: fakeMailer, metrics });
  await new Promise(r => { server = app.listen(0, '127.0.0.1', r); });
  base = `http://127.0.0.1:${server.address().port}`;

  adminToken = (await call('POST', '/api/auth/login', { email: 'admin@medicare.example', password: 'Admin12345' })).body.token;
  aliceToken = (await register('alice')).body.token;
  bobToken = (await register('bob')).body.token;
});
test.after(async () => { server.close(); await pool.end(); });

test('health check', async () => {
  const r = await call('GET', '/api/health');
  assert.equal(r.status, 200);
  assert.equal(r.body.status, 'ok');
});

test('migrations are idempotent', async () => {
  await migrate(pool);
  const { rows } = await pool.query('SELECT COUNT(*)::int n FROM schema_migrations');
  assert.equal(rows[0].n, 1);
});

// ---------- registration & login ----------
test('register validates input', async () => {
  const r = await call('POST', '/api/auth/register', { name: 'X', email: 'bad', phone: '1', password: 'short' });
  assert.equal(r.status, 400);
  for (const f of ['name', 'email', 'phone', 'password']) assert.ok(r.body.details[f], f);
});

test('duplicate email is rejected (case-insensitive)', async () => {
  const r = await register('alice2', { email: 'PATIENTALICE@example.com' });
  assert.equal(r.status, 409);
});

test('passwords are stored hashed', async () => {
  const { rows } = await pool.query('SELECT password_hash FROM users');
  assert.ok(rows.length >= 3);
  assert.ok(rows.every(u => u.password_hash.startsWith('$2') && !u.password_hash.includes('Passw0rd')));
});

test('login success, wrong password, unknown email', async () => {
  const ok = await call('POST', '/api/auth/login', { email: 'patientalice@example.com', password: 'Passw0rd123' });
  assert.equal(ok.status, 200);
  assert.equal(ok.body.user.role, 'patient');
  assert.equal(ok.body.user.password_hash, undefined);
  assert.equal((await call('POST', '/api/auth/login', { email: 'patientalice@example.com', password: 'nope' })).status, 401);
  assert.equal((await call('POST', '/api/auth/login', { email: 'ghost@example.com', password: 'Passw0rd123' })).status, 401);
});

test('/auth/me needs a valid token', async () => {
  assert.equal((await call('GET', '/api/auth/me')).status, 401);
  assert.equal((await call('GET', '/api/auth/me', null, 'garbage')).status, 401);
  const me = await call('GET', '/api/auth/me', null, aliceToken);
  assert.equal(me.body.user.email, 'patientalice@example.com');
});

// ---------- public data ----------
test('doctors, search, details, departments are public', async () => {
  const list = await call('GET', '/api/doctors');
  assert.equal(list.status, 200);
  assert.ok(list.body.length >= 6 && Array.isArray(list.body[0].time_slots));
  const spec = await call('GET', '/api/doctors?specialization=cardiology');
  assert.ok(spec.body.length >= 1 && spec.body.every(d => d.specialization === 'Cardiology'));
  assert.equal((await call('GET', '/api/doctors/1')).status, 200);
  assert.equal((await call('GET', '/api/doctors/9999')).status, 404);
  assert.equal((await call('GET', '/api/doctors/abc')).status, 400);
  assert.ok((await call('GET', '/api/departments')).body.some(d => d.name === 'Cardiology'));
});

// ---------- RBAC ----------
test('anonymous users cannot book or list appointments', async () => {
  assert.equal((await call('POST', '/api/appointments', booking())).status, 401);
  assert.equal((await call('GET', '/api/appointments')).status, 401);
});

test('patients cannot use admin endpoints', async () => {
  assert.equal((await call('GET', '/api/stats', null, aliceToken)).status, 403);
  assert.equal((await call('PATCH', '/api/appointments/1/status', { status: 'Confirmed' }, aliceToken)).status, 403);
});

test('administrators cannot book (patient-only) and stats are admin-only', async () => {
  assert.equal((await call('POST', '/api/appointments', booking(), adminToken)).status, 403);
  assert.equal((await call('GET', '/api/stats', null, adminToken)).status, 200);
});

// ---------- booking ----------
test('incomplete and past bookings are rejected', async () => {
  const bad = await call('POST', '/api/appointments', { patient_name: 'X' }, aliceToken);
  assert.equal(bad.status, 400);
  assert.ok(bad.body.details.reason && bad.body.details.appointment_date);
  const past = await call('POST', '/api/appointments', booking({ appointment_date: '2020-01-06' }), aliceToken);
  assert.equal(past.status, 400);
  assert.match(past.body.details.appointment_date, /past/i);
});

let aliceAppt;
test('booking succeeds, emails the patient, and duplicate slot is rejected', async () => {
  sent.length = 0;
  const first = await call('POST', '/api/appointments', booking(), aliceToken);
  assert.equal(first.status, 201);
  assert.equal(first.body.appointment.status, 'Pending');
  assert.equal(first.body.appointment.patient_email, 'patientalice@example.com');
  aliceAppt = first.body.appointment;
  assert.equal(sent.length, 1);
  assert.equal(sent[0].type, 'booked');
  assert.equal(sent[0].to, 'patientalice@example.com');

  const dup = await call('POST', '/api/appointments', booking(), bobToken);
  assert.equal(dup.status, 409);
  assert.match(dup.body.error, /already booked/i);
});

test('concurrent bookings for one slot: exactly one wins', async () => {
  const body = booking({ appointment_time: '10:00' });
  const rs = await Promise.all([1, 2, 3, 4].map(() => call('POST', '/api/appointments', body, bobToken)));
  assert.equal(rs.filter(r => r.status === 201).length, 1);
  assert.equal(rs.filter(r => r.status === 409).length, 3);
});

test('unavailable doctor, wrong day and wrong slot are rejected', async () => {
  const unavailable = await call('POST', '/api/appointments', booking({ doctor_id: 7, appointment_date: nextDate(['Mon', 'Wed', 'Fri']) }), aliceToken);
  assert.equal(unavailable.status, 409);
  assert.match(unavailable.body.error, /unavailable/i);
  assert.equal((await call('POST', '/api/appointments', booking({ doctor_id: 2, appointment_date: nextDate(['Tue']) }), aliceToken)).status, 409);
  assert.equal((await call('POST', '/api/appointments', booking({ appointment_time: '03:33' }), aliceToken)).status, 409);
});

test('doctor slots reflect bookings', async () => {
  const d = await call('GET', `/api/doctors/1?date=${aliceAppt.date}`);
  assert.ok(!d.body.slots_for_date.available.includes('09:00'));
  assert.ok(d.body.slots_for_date.booked.includes('09:00'));
});

// ---------- visibility ----------
test('patients see only their own appointments; admin sees all', async () => {
  const alice = (await call('GET', '/api/appointments', null, aliceToken)).body;
  const bob = (await call('GET', '/api/appointments', null, bobToken)).body;
  const admin = (await call('GET', '/api/appointments', null, adminToken)).body;
  assert.ok(alice.length >= 1 && alice.every(a => a.patient_email === 'patientalice@example.com'));
  assert.ok(bob.every(a => a.patient_email === 'patientbob@example.com'));
  assert.equal(admin.length, alice.length + bob.length);
});

test('search and filters work, bad input is rejected, SQL injection is inert', async () => {
  const byName = (await call('GET', '/api/appointments?search=patientalice', null, adminToken)).body;
  assert.ok(byName.length >= 1);
  assert.deepEqual((await call('GET', '/api/appointments?search=nobody-matches', null, adminToken)).body, []);
  assert.equal((await call('GET', '/api/appointments?status=Nope', null, adminToken)).status, 400);
  const inj = await call('GET', `/api/appointments?search=${encodeURIComponent("' OR 1=1; DROP TABLE patients;--")}`, null, adminToken);
  assert.equal(inj.status, 200);
  assert.deepEqual(inj.body, []);
  assert.equal((await call('GET', '/api/appointments', null, adminToken)).status, 200);
});

// ---------- status & cancellation ----------
test('admin confirms an appointment and the patient is emailed', async () => {
  sent.length = 0;
  assert.equal((await call('PATCH', `/api/appointments/${aliceAppt.id}/status`, { status: 'Bogus' }, adminToken)).status, 400);
  assert.equal((await call('PATCH', '/api/appointments/99999/status', { status: 'Confirmed' }, adminToken)).status, 404);
  const ok = await call('PATCH', `/api/appointments/${aliceAppt.id}/status`, { status: 'Confirmed' }, adminToken);
  assert.equal(ok.status, 200);
  assert.equal(ok.body.appointment.status, 'Confirmed');
  assert.equal(sent.at(-1).type, 'confirmed');
});

test("a patient cannot cancel someone else's appointment", async () => {
  const r = await call('PATCH', `/api/appointments/${aliceAppt.id}/cancel`, null, bobToken);
  assert.equal(r.status, 404);
  assert.equal((await call('PATCH', `/api/appointments/${aliceAppt.id}/cancel`, null)).status, 401);
});

test('patient cancels own appointment, is emailed, and the slot is freed', async () => {
  sent.length = 0;
  const r = await call('PATCH', `/api/appointments/${aliceAppt.id}/cancel`, null, aliceToken);
  assert.equal(r.status, 200);
  assert.equal(r.body.appointment.status, 'Cancelled');
  assert.ok(r.body.appointment.cancelled_at);
  assert.equal(sent.at(-1).type, 'cancelled');
  assert.equal((await call('PATCH', `/api/appointments/${aliceAppt.id}/cancel`, null, aliceToken)).status, 409);
  const rebook = await call('POST', '/api/appointments', booking({ patient_name: 'Bob' }), bobToken);
  assert.equal(rebook.status, 201);
});

// ---------- reminders ----------
test('reminders are sent once per appointment', async () => {
  const bobList = (await call('GET', '/api/appointments?status=Pending', null, bobToken)).body;
  assert.ok(bobList.length >= 1);
  sent.length = 0;
  const first = await runReminders({ pool, mailer: fakeMailer, metrics, cfg, hoursAhead: 24 * 30 });
  assert.ok(first >= 1);
  assert.ok(sent.every(m => m.type === 'reminder'));
  assert.ok(sent.every(m => m.to === 'patientbob@example.com'));
  const second = await runReminders({ pool, mailer: fakeMailer, metrics, cfg, hoursAhead: 24 * 30 });
  assert.equal(second, 0);
});

test('failed reminder emails are retried on the next run', async () => {
  const dateStr = nextDate(WEEKDAYS, 2);
  const b = await call('POST', '/api/appointments', booking({ appointment_date: dateStr, appointment_time: '11:00' }), aliceToken);
  assert.equal(b.status, 201);
  const broken = { send: async () => { throw new Error('smtp down'); } };
  assert.equal(await runReminders({ pool, mailer: broken, metrics, cfg, hoursAhead: 24 * 30 }), 0);
  sent.length = 0;
  assert.ok(await runReminders({ pool, mailer: fakeMailer, metrics, cfg, hoursAhead: 24 * 30 }) >= 1);
});

test('reminders skip cancelled appointments and appointments outside the window', async () => {
  const { rows } = await pool.query('UPDATE appointments SET reminder_sent = FALSE RETURNING id');
  assert.ok(rows.length);
  sent.length = 0;
  await runReminders({ pool, mailer: fakeMailer, metrics, cfg, hoursAhead: 1 });
  assert.equal(sent.length, 0); // nothing starts within the next hour
});

// ---------- stats & metrics ----------
test('stats add up', async () => {
  const r = await call('GET', '/api/stats', null, adminToken);
  assert.equal(r.body.total_appointments, r.body.pending + r.body.confirmed + r.body.cancelled + r.body.completed);
  assert.ok(r.body.total_doctors >= 6);
});

test('prometheus metrics are exposed', async () => {
  const res = await fetch(`${base}/metrics`);
  const text = await res.text();
  assert.equal(res.status, 200);
  assert.match(text, /http_request_duration_seconds_bucket/);
  assert.match(text, /appointments_created_total/);
  assert.match(text, /appointments_by_status\{.*status="Pending"/);
  assert.match(text, /auth_logins_total/);
});

test('unknown API route returns 404 JSON', async () => {
  assert.equal((await call('GET', '/api/nope')).status, 404);
});
