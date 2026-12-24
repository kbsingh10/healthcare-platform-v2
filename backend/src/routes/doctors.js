'use strict';

const express = require('express');
const { nowInZone, isRealDate, dayName } = require('../util');

module.exports = function doctorRoutes({ pool, cfg }) {
  const r = express.Router();

  r.get('/doctors', async (req, res) => {
    const spec = String(req.query.specialization || '').trim();
    const search = String(req.query.search || '').trim();
    const where = [];
    const params = [];
    if (spec) { params.push(spec); where.push(`lower(specialization) = lower($${params.length})`); }
    if (search) {
      params.push(`%${search.replace(/[\\%_]/g, c => `\\${c}`)}%`);
      where.push(`(specialization ILIKE $${params.length} OR name ILIKE $${params.length})`);
    }
    if (req.query.available === 'true') where.push(`availability = 'Available'`);
    const { rows } = await pool.query(
      `SELECT * FROM doctors ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY name`, params);
    res.json(rows);
  });

  r.get('/doctors/:id', async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1) return res.status(400).json({ error: 'Invalid doctor id' });
    const { rows } = await pool.query('SELECT * FROM doctors WHERE id = $1', [id]);
    if (!rows[0]) return res.status(404).json({ error: 'Doctor not found' });
    const doctor = rows[0];

    const date = String(req.query.date || '');
    if (date) {
      if (!isRealDate(date)) return res.status(400).json({ error: 'date must be YYYY-MM-DD' });
      const taken = (await pool.query(
        `SELECT appointment_time FROM appointments WHERE doctor_id = $1 AND appointment_date = $2 AND status <> 'Cancelled'`,
        [id, date])).rows.map(x => x.appointment_time);
      const now = nowInZone(cfg.timezone);
      const open = doctor.availability === 'Available' && doctor.available_days.includes(dayName(date)) && date >= now.date;
      doctor.slots_for_date = {
        date,
        available: open
          ? doctor.time_slots.filter(t => !taken.includes(t) && !(date === now.date && t <= now.time))
          : [],
        booked: taken,
      };
    }
    res.json(doctor);
  });

  r.get('/departments', async (req, res) => {
    const { rows } = await pool.query(`
      SELECT specialization AS name, COUNT(*)::int AS doctor_count,
             (COUNT(*) FILTER (WHERE availability = 'Available'))::int AS available_doctors
      FROM doctors GROUP BY specialization ORDER BY specialization`);
    res.json(rows);
  });

  return r;
};
