'use strict';

const nodeEnv = process.env.NODE_ENV || 'development';
const isProd = nodeEnv === 'production';

const jwtSecret = process.env.JWT_SECRET || (isProd ? '' : 'dev-insecure-secret-change-me');
if (isProd && !jwtSecret) {
  // Fail fast: never run production auth on a missing secret.
  throw new Error('JWT_SECRET must be set in production');
}

module.exports = {
  nodeEnv,
  isProd,
  port: Number(process.env.PORT || 3000),
  databaseUrl: process.env.DATABASE_URL,
  jwtSecret,
  jwtTtl: process.env.JWT_TTL || '30d',
  otpTtlSec: Number(process.env.OTP_TTL_SEC || 300),
  // Demo shop seeded for a frictionless competition demo.
  demoPhone: process.env.DEMO_PHONE || '9999999999',
  // When true (default in dev), the OTP is returned in the API response and
  // logged, so there is no need for a real SMS gateway. Flip off in prod and
  // wire a provider in auth.js -> sendOtp().
  exposeOtp: process.env.EXPOSE_OTP ? process.env.EXPOSE_OTP === 'true' : !isProd,
};
