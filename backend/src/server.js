'use strict';

const cron = require('node-cron');
const { load } = require('./config');
const { createPool, waitForDb, migrate, seed } = require('./db');
const { createMetrics } = require('./metrics');
const { createMailer } = require('./mailer');
const { createApp } = require('./app');
const { runReminders } = require('./reminders');

async function main() {
  const cfg = load();
  const pool = createPool(cfg.databaseUrl);
  await waitForDb(pool);
  await migrate(pool);
  await seed(pool, cfg);

  const metrics = createMetrics(pool, cfg);
  const mailer = createMailer(cfg, metrics);
  const app = createApp({ pool, cfg, mailer, metrics });

  const server = app.listen(cfg.port, cfg.host, () =>
    console.log(`healthcare-backend [${cfg.appEnv}] listening on ${cfg.host}:${cfg.port}`));

  let task;
  if (cfg.reminders.enabled) {
    task = cron.schedule(cfg.reminders.cron, () =>
      runReminders({ pool, mailer, metrics, cfg }).catch(err => console.error('Reminder job failed:', err.message)));
    console.log(`Reminder job scheduled (${cfg.reminders.cron}, ${cfg.reminders.hoursAhead}h ahead)`);
  }

  const shutdown = signal => {
    console.log(`${signal} received, shutting down`);
    if (task) task.stop();
    server.close(async () => { await pool.end(); process.exit(0); });
    setTimeout(() => process.exit(1), 10000).unref();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

main().catch(err => { console.error('Fatal:', err); process.exit(1); });
