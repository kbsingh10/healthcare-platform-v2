'use strict';

const nodemailer = require('nodemailer');

// Without SMTP_HOST the mail is only logged (handy for local development).
function createMailer(cfg, metrics) {
  const transport = cfg.mail.host
    ? nodemailer.createTransport({
        host: cfg.mail.host, port: cfg.mail.port, secure: cfg.mail.secure,
        auth: cfg.mail.user ? { user: cfg.mail.user, pass: cfg.mail.pass } : undefined,
      })
    : nodemailer.createTransport({ jsonTransport: true });

  return {
    async send(type, to, { subject, text }) {
      try {
        const info = await transport.sendMail({ from: cfg.mail.from, to, subject, text });
        if (!cfg.mail.host) console.log(`[mail:${type}] to=${to} subject="${subject}"`);
        metrics && metrics.emails.inc({ type, result: 'ok' });
        return info;
      } catch (err) {
        console.error(`[mail:${type}] failed to send to ${to}: ${err.message}`);
        metrics && metrics.emails.inc({ type, result: 'error' });
        throw err;
      }
    },
  };
}

const details = a => [
  `Appointment ID: #${a.id}`,
  `Doctor: ${a.doctor_name} (${a.specialization})`,
  `Date: ${a.date}`,
  `Time: ${a.time}`,
  `Status: ${a.status}`,
].join('\n');

const templates = {
  booked: (a, app) => ({
    subject: `${app}: appointment #${a.id} received`,
    text: `Hello ${a.patient_name},\n\nWe have received your appointment request.\n\n${details(a)}\n\nYou will get another email once the hospital confirms it.\n\n${app}`,
  }),
  confirmed: (a, app) => ({
    subject: `${app}: appointment #${a.id} confirmed`,
    text: `Hello ${a.patient_name},\n\nYour appointment is confirmed.\n\n${details(a)}\n\n${app}`,
  }),
  cancelled: (a, app) => ({
    subject: `${app}: appointment #${a.id} cancelled`,
    text: `Hello ${a.patient_name},\n\nYour appointment has been cancelled.\n\n${details(a)}\n\nYou can book a new one at any time.\n\n${app}`,
  }),
  reminder: (a, app) => ({
    subject: `${app}: reminder for your appointment on ${a.date} at ${a.time}`,
    text: `Hello ${a.patient_name},\n\nThis is a reminder of your upcoming appointment.\n\n${details(a)}\n\nPlease arrive 10 minutes early.\n\n${app}`,
  }),
};

module.exports = { createMailer, templates };
