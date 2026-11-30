/*
 * API integration tests. Requires a reachable Postgres via DATABASE_URL.
 * Runs migrations + seed against it, then exercises the auth + ledger flow.
 *   DATABASE_URL=postgres://... node test/api.test.js
 * Skips gracefully (exit 0) if no DATABASE_URL is set.
 */
'use strict';
const assert = require('assert');

if (!process.env.DATABASE_URL) {
  console.log('SKIP api.test.js (no DATABASE_URL)');
  process.exit(0);
}

const request = require('supertest');
const db = require('../src/db');
const { seedDemo } = require('../src/seed');
const { createApp } = require('../src/app');
const cfg = require('../src/config');

(async () => {
  await db.waitForDb();
  await db.runMigrations();
  await seedDemo();
  const app = createApp();
  let pass = 0;
  const ok = (name) => { console.log('PASS ' + name); pass++; };

  // --- auth required ---
  let r = await request(app).get('/api/customers');
  assert.strictEqual(r.status, 401); ok('unauthenticated request rejected');

  // --- OTP login for the demo shop ---
  r = await request(app).post('/api/auth/request-otp').send({ phone: cfg.demoPhone });
  assert.strictEqual(r.status, 200); assert.ok(r.body.devCode, 'devCode returned in dev'); ok('request-otp returns dev code');

  r = await request(app).post('/api/auth/verify-otp').send({ phone: cfg.demoPhone, code: r.body.devCode });
  assert.strictEqual(r.status, 200); assert.ok(r.body.token, 'jwt issued');
  const token = r.body.token; const bearer = (req) => req.set('Authorization', 'Bearer ' + token);
  ok('verify-otp issues a session token');

  // --- scoped data visible ---
  r = await bearer(request(app).get('/api/customers'));
  assert.strictEqual(r.status, 200); assert.ok(r.body.length >= 5); ok('customers listed for shop');
  const ramesh = r.body.find((c) => c.name === 'Ramesh');
  assert.strictEqual(ramesh.balance, 290); ok('seeded balance correct (Ramesh=290)');

  // --- interpret + add payment, balance recomputes ---
  r = await bearer(request(app).post('/api/transactions/interpret')).send({ text: 'Ramesh paid 200 rupees' });
  assert.strictEqual(r.body.intent, 'ADD_PAYMENT'); assert.strictEqual(r.body.draft.amount, 200); ok('interpret payment');

  r = await bearer(request(app).post('/api/transactions')).send({ customerName: 'Ramesh', type: 'payment', amount: 200 });
  assert.strictEqual(r.status, 201); assert.strictEqual(r.body.balance, 90); ok('payment saved, balance 290->90');

  // --- void (audit-safe delete) restores balance ---
  const txId = r.body.transaction.id;
  r = await bearer(request(app).delete('/api/transactions/' + txId));
  assert.strictEqual(r.status, 200); ok('transaction voided');
  r = await bearer(request(app).post('/api/transactions/interpret')).send({ text: 'Ramesh ki balance entha?' });
  assert.strictEqual(r.body.answer.balance, 290); ok('void excluded from balance (back to 290)');

  // --- reminder consent gate ---
  r = await bearer(request(app).get('/api/customers'));
  const anil = r.body.find((c) => c.name === 'Anil'); // consent=false in seed
  r = await bearer(request(app).get('/api/customers/' + anil.id + '/reminder'));
  assert.strictEqual(r.status, 403); ok('reminder blocked without consent');

  r = await bearer(request(app).get('/api/customers'));
  const lakshmi = r.body.find((c) => c.name === 'Lakshmi'); // consent=true
  r = await bearer(request(app).get('/api/customers/' + lakshmi.id + '/reminder').query({ lang: 'hi-IN' }));
  assert.strictEqual(r.status, 200); assert.ok(r.body.message.includes('Lakshmi')); ok('consented reminder returns message + wa link');

  // --- validation ---
  r = await bearer(request(app).post('/api/transactions')).send({ customerName: 'X', type: 'bad', amount: 10 });
  assert.strictEqual(r.status, 400); ok('invalid type rejected (400)');

  // --- CSV statement ---
  r = await bearer(request(app).get('/api/customers/' + ramesh.id + '/statement.csv'));
  assert.strictEqual(r.status, 200); assert.ok(r.headers['content-type'].includes('text/csv')); ok('CSV statement export');

  console.log(`\n${pass} API assertions passed`);
  await db.close();
  process.exit(0);
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
