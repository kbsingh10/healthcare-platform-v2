'use strict';

const e = process.env;
const env = e.NODE_ENV || 'development';

function load() {
  const cfg = {
    env,
    isProd: env === 'production' || env === 'staging',
    port: Number(e.PORT) || 3000,
    // Inside Docker the container must listen on 0.0.0.0; the port is never published to the host.
    host: e.HOST || '127.0.0.1',
    databaseUrl: e.DATABASE_URL,
    jwtSecret: e.JWT_SECRET,
    jwtExpiresIn: e.JWT_EXPIRES_IN || '8h',
    timezone: e.APP_TIMEZONE || 'Asia/Kathmandu',
    adminEmail: e.ADMIN_EMAIL,
    adminPassword: e.ADMIN_PASSWORD,
    appName: e.APP_NAME || 'MediCare Hospital',
    appEnv: e.APP_ENV || env,
    mail: {
      host: e.SMTP_HOST,
      port: Number(e.SMTP_PORT) || 587,
      secure: e.SMTP_SECURE === 'true',
      user: e.SMTP_USER,
      pass: e.SMTP_PASS,
      from: e.MAIL_FROM || 'MediCare Hospital <no-reply@medicare.example>',
    },
    reminders: {
      enabled: e.REMINDERS_ENABLED !== 'false',
      hoursAhead: Number(e.REMINDER_HOURS) || 24,
      cron: e.REMINDER_CRON || '*/15 * * * *',
    },
  };
  if (!cfg.databaseUrl) throw new Error('DATABASE_URL is required');
  if (cfg.isProd && (!cfg.jwtSecret || cfg.jwtSecret.length < 32)) {
    throw new Error('JWT_SECRET (at least 32 characters) is required in production/staging');
  }
  if (!cfg.jwtSecret) cfg.jwtSecret = 'dev-only-secret-not-for-production-use';
  return cfg;
}

module.exports = { load };
