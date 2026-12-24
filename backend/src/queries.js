'use strict';

const APPT_SELECT = `
  SELECT a.id, a.appointment_date AS date, a.appointment_time AS time, a.reason, a.status,
         a.created_at, a.cancelled_at,
         p.id AS patient_id, p.name AS patient_name, p.email AS patient_email, p.phone AS patient_phone,
         d.id AS doctor_id, d.name AS doctor_name, d.specialization, d.consultation_fee
  FROM appointments a
  JOIN patients p ON p.id = a.patient_id
  JOIN doctors  d ON d.id = a.doctor_id`;

module.exports = { APPT_SELECT };
