'use strict';

const client = require('prom-client');

function createMetrics(pool, cfg) {
  const register = new client.Registry();
  register.setDefaultLabels({ app: 'healthcare-backend', env: cfg.appEnv });
  client.collectDefaultMetrics({ register });

  const httpDuration = new client.Histogram({
    name: 'http_request_duration_seconds', help: 'HTTP request duration',
    labelNames: ['method', 'route', 'status'], buckets: [0.01, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5],
    registers: [register],
  });
  const counter = (name, help, labelNames = []) =>
    new client.Counter({ name, help, labelNames, registers: [register] });

  const m = {
    register,
    httpDuration,
    appointmentsCreated: counter('appointments_created_total', 'Appointments booked'),
    appointmentsCancelled: counter('appointments_cancelled_total', 'Appointments cancelled'),
    logins: counter('auth_logins_total', 'Login attempts', ['result']),
    registrations: counter('auth_registrations_total', 'Patient registrations'),
    emails: counter('emails_total', 'Emails sent', ['type', 'result']),
    reminders: counter('reminders_sent_total', 'Reminder emails sent'),
  };

  new client.Gauge({
    name: 'appointments_by_status', help: 'Appointments by status', labelNames: ['status'], registers: [register],
    async collect() {
      this.reset();
      const { rows } = await pool.query('SELECT status, COUNT(*)::int AS n FROM appointments GROUP BY status');
      for (const s of ['Pending', 'Confirmed', 'Cancelled', 'Completed']) this.set({ status: s }, 0);
      rows.forEach(r => this.set({ status: r.status }, r.n));
    },
  });
  return m;
}

function httpMetrics(metrics) {
  return (req, res, next) => {
    const end = metrics.httpDuration.startTimer();
    res.on('finish', () => {
      const route = req.route ? (req.baseUrl || '') + req.route.path : 'unmatched';
      end({ method: req.method, route, status: res.statusCode });
    });
    next();
  };
}

module.exports = { createMetrics, httpMetrics };
