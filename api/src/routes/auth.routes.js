'use strict';
const express = require('express');
const rateLimit = require('express-rate-limit');
const auth = require('../auth');

const router = express.Router();
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// Throttle OTP endpoints to blunt abuse / brute force.
const limiter = rateLimit({ windowMs: 10 * 60 * 1000, max: 20, standardHeaders: true, legacyHeaders: false });
router.use(limiter);

router.post('/request-otp', wrap(async (req, res) => {
  const out = await auth.requestOtp(req.body.phone);
  res.json({ sent: true, phone: out.phone, devCode: out.devCode });
}));

router.post('/verify-otp', wrap(async (req, res) => {
  const out = await auth.verifyOtp(req.body.phone, req.body.code);
  res.json(out);
}));

module.exports = router;
