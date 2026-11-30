'use strict';
const express = require('express');
const ledger = require('../services/ledger.service');
const { httpError } = require('../auth');

const router = express.Router();
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

router.get('/', wrap(async (req, res) => res.json(await ledger.listCustomers(req.shopId))));

router.post('/', wrap(async (req, res) => {
  const name = (req.body.name || '').trim();
  if (!name) throw httpError(400, 'name is required');
  const c = await ledger.findOrCreateCustomer(req.shopId, name);
  res.status(201).json(await ledger.getCustomer(req.shopId, c.id));
}));

router.get('/:id', wrap(async (req, res) => {
  const customer = await ledger.getCustomer(req.shopId, Number(req.params.id));
  if (!customer) throw httpError(404, 'customer not found');
  const transactions = await ledger.customerTransactions(req.shopId, customer.id);
  res.json({ customer, transactions });
}));

// Update consent / phone for reminders.
router.patch('/:id', wrap(async (req, res) => {
  const customer = await ledger.getCustomer(req.shopId, Number(req.params.id));
  if (!customer) throw httpError(404, 'customer not found');
  const fields = [], vals = [];
  if (typeof req.body.reminderConsent === 'boolean') { fields.push('reminder_consent = $' + (vals.push(req.body.reminderConsent) + 1)); }
  if (typeof req.body.phone === 'string') { fields.push('phone = $' + (vals.push(req.body.phone.trim()) + 1)); }
  if (!fields.length) throw httpError(400, 'nothing to update');
  const db = require('../db');
  await db.query(`UPDATE customers SET ${fields.join(', ')} WHERE id = $1 AND shop_id = $${vals.length + 2}`,
    [customer.id, ...vals, req.shopId]);
  res.json(await ledger.getCustomer(req.shopId, customer.id));
}));

// Build a consented, templated reminder message + WhatsApp deep link.
router.get('/:id/reminder', wrap(async (req, res) => {
  const customer = await ledger.getCustomer(req.shopId, Number(req.params.id));
  if (!customer) throw httpError(404, 'customer not found');
  if (!customer.reminderConsent) throw httpError(403, 'customer has not consented to reminders');
  if (customer.balance <= 0) throw httpError(400, 'no pending balance to remind about');

  const lang = (req.query.lang || 'en-IN');
  const msg = reminderMessage(lang, customer.name, customer.balance);
  const waLink = customer.phone && /\d{10}/.test(customer.phone)
    ? `https://wa.me/91${customer.phone.replace(/\D/g, '').slice(-10)}?text=${encodeURIComponent(msg)}`
    : null;
  res.json({ message: msg, whatsapp: waLink, hasPhone: !!waLink });
}));

function reminderMessage(lang, name, bal) {
  const amt = '₹' + Number(bal).toLocaleString('en-IN');
  if (lang === 'hi-IN') return `Namaste ${name} ji, aapke ${amt} baaki hain. Jab sahuliyat ho tab de dijiyega. Dhanyavaad.`;
  if (lang === 'te-IN') return `Namaskaram ${name} garu, mee balance ${amt} undi. Vipu unnappudu ivvandi. Dhanyavaadaalu.`;
  return `Hello ${name}, a gentle reminder that ${amt} is pending on your account. Please pay when convenient. Thank you.`;
}

module.exports = router;
