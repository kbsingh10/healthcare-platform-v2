'use strict';

const express = require('express');
const { requireAuth, requireRole } = require('../auth');
const { templates } = require('../mailer');
const { APPT_SELECT } = require('../queries');
const { nowInZone, isRealDate, dayName, escapeLike } = require('../util');

const STATUSES = ['Pending', 'Confirmed', 'Cancelled', 'Completed'];
const PHONE_RE = /^[+()\-\d\s]{7,20}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

module.exports = function appointmentRoutes({ pool, cfg, mailer, metrics }) {
  const r = express.Router();

  // Email is best-effort: a mail failure never fails the request.
  const notify = (type, appt) =>
    mailer.send(type, appt.patient_email, templates[type](appt, cfg.appName)).catch(() => {});

  const getAppt = async id => (await pool.query(`${APPT_SELECT} WHERE a.id = $1`, [id])).rows[0];

  // Patients only ever see their own appointments; administrators see everything.
  r.get('/', requireAuth, async (req, res) => {
    const where = [];
    const params = [];
    const bind = v => { params.push(v); return `$${params.length}`; };
    const { search, date, status, doctor_id } = req.query;

    if (req.user.role === 'patient') where.push(`p.user_id = ${bind(req.user.id)}`);
    if (search) {
      const p = bind(`%${escapeLike(String(search).trim())}%`);
      where.push(`(p.name ILIKE ${p} OR p.email ILIKE ${p})`);
    }
    if (date) {
      if (!isRealDate(String(date))) return res.status(400).json({ error: 'date must be YYYY-MM-DD' });
      where.push(`a.appointment_date = ${bind(String(date))}`);
    }
    if (status) {
      if (!STATUSES.includes(String(status))) {
        return res.status(400).json({ error: `status must be one of: ${STATUSES.join(', ')}` });
      }
      where.push(`a.status = ${bind(String(status))}`);
    }
    if (doctor_id) {
      const did = Number(doctor_id);
      if (!Number.isInteger(did)) return res.status(400).json({ error: 'Invalid doctor_id' });
      where.push(`a.doctor_id = ${bind(did)}`);
    }
    const sql = `${APPT_SELECT} ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
                 ORDER BY a.appointment_date DESC, a.appointment_time DESC, a.id DESC`;
    res.json((await pool.query(sql, params)).rows);
  });

  r.post('/', requireRole('patient'), async (req, res) => {
    const b = req.body || {};
    const me = (await pool.query('SELECT * FROM patients WHERE user_id = $1', [req.user.id])).rows[0];
    if (!me) return res.status(403).json({ error: 'Only patient accounts can book appointments' });

    const name = String(b.patient_name || me.name).trim();
    const phone = String(b.phone || me.phone).trim();
    const reason = String(b.reason || '').trim();
    const date = String(b.appointment_date || '').trim();
    const time = String(b.appointment_time || '').trim();
    const doctorId = Number(b.doctor_id);
    const now = nowInZone(cfg.timezone);
    const errors = {};

    if (name.length < 2 || name.length > 100) errors.patient_name = 'Name must be 2-100 characters';
    if (!PHONE_RE.test(phone)) errors.phone = 'A valid phone number is required';
    if (!Number.isInteger(doctorId) || doctorId < 1) errors.doctor_id = 'Please select a doctor';
    if (!isRealDate(date)) errors.appointment_date = 'Date must be a valid YYYY-MM-DD value';
    else if (date < now.date) errors.appointment_date = 'Appointments cannot be booked for past dates';
    if (!TIME_RE.test(time)) errors.appointment_time = 'Time must be a valid HH:MM value';
    else if (!errors.appointment_date && date === now.date && time <= now.time) {
      errors.appointment_time = 'That time has already passed today';
    }
    if (reason.length < 3 || reason.length > 500) errors.reason = 'Reason must be 3-500 characters';
    if (Object.keys(errors).length) return res.status(400).json({ error: 'Validation failed', details: errors });

    const doctor = (await pool.query('SELECT * FROM doctors WHERE id = $1', [doctorId])).rows[0];
    if (!doctor) return res.status(404).json({ error: 'Doctor not found' });
    if (doctor.availability !== 'Available') {
      return res.status(409).json({ error: `${doctor.name} is currently unavailable for booking` });
    }
    if (!doctor.available_days.includes(dayName(date))) {
      return res.status(409).json({
        error: `${doctor.name} is not available on ${dayName(date)}. Available days: ${doctor.available_days.join(', ')}`,
      });
    }
    if (!doctor.time_slots.includes(time)) {
      return res.status(409).json({ error: `${time} is not one of ${doctor.name}'s time slots` });
    }

    try {
      await pool.query('UPDATE patients SET name = $1, phone = $2 WHERE id = $3', [name, phone, me.id]);
      // The partial unique index is the real guard against double booking (race-proof).
      const ins = await pool.query(
        `INSERT INTO appointments (patient_id, doctor_id, appointment_date, appointment_time, reason)
         VALUES ($1,$2,$3,$4,$5) RETURNING id`, [me.id, doctorId, date, time, reason]);
      const appt = await getAppt(ins.rows[0].id);
      metrics.appointmentsCreated.inc();
      notify('booked', appt);
      res.status(201).json({ message: 'Appointment booked successfully', appointment: appt });
    } catch (err) {
      if (err.code === '23505') {
        return res.status(409).json({ error: 'This time slot is already booked for the selected doctor' });
      }
      throw err;
    }
  });

  // Patients cancel their own appointment.
  r.patch('/:id/cancel', requireRole('patient'), async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1) return res.status(400).json({ error: 'Invalid appointment id' });
    const appt = await getAppt(id);
    const mine = appt && (await pool.query('SELECT 1 FROM patients WHERE id = $1 AND user_id = $2',
      [appt.patient_id, req.user.id])).rowCount === 1;
    if (!mine) return res.status(404).json({ error: 'Appointment not found' }); // do not reveal other patients' ids
    if (!['Pending', 'Confirmed'].includes(appt.status)) {
      return res.status(409).json({ error: `A ${appt.status.toLowerCase()} appointment cannot be cancelled` });
    }
    const now = nowInZone(cfg.timezone);
    if (appt.date < now.date || (appt.date === now.date && appt.time <= now.time)) {
      return res.status(409).json({ error: 'Past appointments cannot be cancelled' });
    }
    await pool.query(`UPDATE appointments SET status = 'Cancelled', cancelled_at = now() WHERE id = $1`, [id]);
    const updated = await getAppt(id);
    metrics.appointmentsCancelled.inc();
    notify('cancelled', updated);
    res.json({ message: 'Appointment cancelled', appointment: updated });
  });

  // Administrators change any status.
  r.patch('/:id/status', requireRole('admin'), async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1) return res.status(400).json({ error: 'Invalid appointment id' });
    const status = String((req.body || {}).status || '');
    if (!STATUSES.includes(status)) {
      return res.status(400).json({ error: `status must be one of: ${STATUSES.join(', ')}` });
    }
    const existing = await getAppt(id);
    if (!existing) return res.status(404).json({ error: 'Appointment not found' });

    try {
      await pool.query(
        `UPDATE appointments SET status = $1,
           cancelled_at = CASE WHEN $1 = 'Cancelled' THEN now() ELSE NULL END WHERE id = $2`, [status, id]);
    } catch (err) {
      if (err.code === '23505') {
        return res.status(409).json({ error: 'Cannot reopen: that slot has since been booked by someone else' });
      }
      throw err;
    }
    const updated = await getAppt(id);
    if (status !== existing.status) {
      if (status === 'Confirmed') notify('confirmed', updated);
      if (status === 'Cancelled') { metrics.appointmentsCancelled.inc(); notify('cancelled', updated); }
    }
    res.json({ message: 'Status updated', appointment: updated });
  });

  return r;
};
