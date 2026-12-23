'use strict';

const { APPT_SELECT } = require('./queries');
const { templates } = require('./mailer');

// Sends a reminder for every Pending/Confirmed appointment starting within `hoursAhead` hours.
// Rows are claimed atomically (FOR UPDATE SKIP LOCKED + reminder_sent flag), so an appointment
// is reminded once even if several backend instances run the job. A failed send is un-claimed
// so the next run retries it.
async function runReminders({ pool, mailer, metrics, cfg, hoursAhead = cfg.reminders.hoursAhead }) {
  const { rows: claimed } = await pool.query(
    `WITH due AS (
       SELECT a.id FROM appointments a
       WHERE a.status IN ('Pending','Confirmed') AND NOT a.reminder_sent
         AND (a.appointment_date + a.appointment_time::time) AT TIME ZONE $1
             BETWEEN now() AND now() + make_interval(hours => $2::int)
       FOR UPDATE SKIP LOCKED)
     UPDATE appointments SET reminder_sent = TRUE WHERE id IN (SELECT id FROM due) RETURNING id`,
    [cfg.timezone, hoursAhead]);
  if (!claimed.length) return 0;

  const { rows } = await pool.query(`${APPT_SELECT} WHERE a.id = ANY($1::int[])`, [claimed.map(r => r.id)]);
  let sent = 0;
  for (const appt of rows) {
    try {
      await mailer.send('reminder', appt.patient_email, templates.reminder(appt, cfg.appName));
      metrics && metrics.reminders.inc();
      sent++;
    } catch {
      await pool.query('UPDATE appointments SET reminder_sent = FALSE WHERE id = $1', [appt.id]);
    }
  }
  if (sent) console.log(`Reminders sent: ${sent}`);
  return sent;
}

module.exports = { runReminders };
