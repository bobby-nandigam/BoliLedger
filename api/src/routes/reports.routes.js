'use strict';
const express = require('express');
const ledger = require('../services/ledger.service');
const { httpError } = require('../auth');

const router = express.Router();
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

router.get('/summary', wrap(async (req, res) => res.json(await ledger.summary(req.shopId))));

router.get('/trend', wrap(async (req, res) => {
  const days = Math.min(Number(req.query.days) || 7, 31);
  res.json(await ledger.trend(req.shopId, days));
}));

// Per-customer statement as CSV (a real-world "give me my khata" export).
router.get('/customers/:id/statement.csv', wrap(async (req, res) => {
  const customer = await ledger.getCustomer(req.shopId, Number(req.params.id));
  if (!customer) throw httpError(404, 'customer not found');
  const tx = await ledger.customerTransactions(req.shopId, customer.id);
  const esc = (v) => '"' + String(v).replace(/"/g, '""') + '"';
  const lines = [['Date', 'Type', 'Amount', 'Note', 'Status'].join(',')];
  tx.forEach((t) => lines.push([
    esc(new Date(t.created_at).toLocaleString('en-IN')),
    t.type, t.amount, esc(t.note || ''), t.voided ? 'VOID' : 'ok',
  ].join(',')));
  lines.push('');
  lines.push(['', '', '', 'Balance', customer.balance].join(','));
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${customer.name}-statement.csv"`);
  res.send(lines.join('\n'));
}));

module.exports = router;
