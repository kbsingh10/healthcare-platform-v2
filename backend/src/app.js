'use strict';

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const { authenticate, requireRole } = require('./auth');
const { httpMetrics } = require('./metrics');

function createApp({ pool, cfg, mailer, metrics }) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1); // behind the Nginx container: real client IP for rate limiting/logs
  app.use(helmet());
  app.use(cors());
  app.use(express.json({ limit: '50kb' }));
  if (cfg.env !== 'test') app.use(morgan('combined'));
  app.use(httpMetrics(metrics));
  app.use(authenticate(cfg));

  const deps = { pool, cfg, mailer, metrics };

  // Prometheus scrapes this over the internal Docker network. It is not under /api,
  // so the public Nginx never proxies it.
  app.get('/metrics', async (req, res) => {
    res.set('Content-Type', metrics.register.contentType);
    res.end(await metrics.register.metrics());
  });

  app.get('/api/health', async (req, res) => {
    try {
      await pool.query('SELECT 1');
      res.json({ status: 'ok', env: cfg.appEnv, uptime: Math.round(process.uptime()), timestamp: new Date().toISOString() });
    } catch {
      res.status(503).json({ status: 'error', message: 'Database unavailable' });
    }
  });

  app.use('/api/auth', require('./routes/auth')(deps));
  app.use('/api', require('./routes/doctors')(deps));
  app.use('/api/appointments', require('./routes/appointments')(deps));

  app.get('/api/stats', requireRole('admin'), async (req, res) => {
    const { rows } = await pool.query(`
      SELECT COUNT(*)::int AS total,
             (COUNT(*) FILTER (WHERE status='Pending'))::int   AS pending,
             (COUNT(*) FILTER (WHERE status='Confirmed'))::int AS confirmed,
             (COUNT(*) FILTER (WHERE status='Cancelled'))::int AS cancelled,
             (COUNT(*) FILTER (WHERE status='Completed'))::int AS completed
      FROM appointments`);
    const doctors = (await pool.query('SELECT COUNT(*)::int AS n FROM doctors')).rows[0].n;
    const c = rows[0];
    res.json({
      total_doctors: doctors, total_appointments: c.total,
      pending: c.pending, confirmed: c.confirmed, cancelled: c.cancelled, completed: c.completed,
    });
  });

  app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON body' });
    console.error(err);
    res.status(500).json({ error: 'Internal server error' });
  });

  return app;
}

module.exports = { createApp };
