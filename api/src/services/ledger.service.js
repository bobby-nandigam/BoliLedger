'use strict';
const db = require('../db');

// Balance convention: positive = customer owes the shopkeeper. Voided entries
// are always excluded from balances and summaries.
const BAL = `COALESCE(SUM(CASE WHEN t.type='credit' THEN t.amount ELSE -t.amount END)
             FILTER (WHERE t.voided = false), 0)::float8`;

async function listCustomers(shopId) {
  const { rows } = await db.query(
    `SELECT c.id, c.name, c.phone, c.reminder_consent, ${BAL} AS balance
     FROM customers c LEFT JOIN transactions t ON t.customer_id = c.id
     WHERE c.shop_id = $1
     GROUP BY c.id ORDER BY balance DESC, c.name ASC`, [shopId]
  );
  return rows.map(mapCustomer);
}

async function getCustomer(shopId, id) {
  const { rows } = await db.query(
    `SELECT c.id, c.name, c.phone, c.reminder_consent, ${BAL} AS balance
     FROM customers c LEFT JOIN transactions t ON t.customer_id = c.id
     WHERE c.shop_id = $1 AND c.id = $2 GROUP BY c.id`, [shopId, id]
  );
  return rows[0] ? mapCustomer(rows[0]) : null;
}

async function getCustomerByName(shopId, name) {
  const { rows } = await db.query(
    `SELECT c.id, c.name, c.phone, c.reminder_consent, ${BAL} AS balance
     FROM customers c LEFT JOIN transactions t ON t.customer_id = c.id
     WHERE c.shop_id = $1 AND lower(c.name) = lower($2) GROUP BY c.id`, [shopId, name]
  );
  return rows[0] ? mapCustomer(rows[0]) : null;
}

// Find a customer by case-insensitive name within a shop, creating if absent.
async function findOrCreateCustomer(shopId, name) {
  return db.withTx(async (c) => {
    const found = await c.query('SELECT id, name FROM customers WHERE shop_id = $1 AND lower(name) = lower($2)', [shopId, name]);
    if (found.rows[0]) return found.rows[0];
    return (await c.query('INSERT INTO customers (shop_id, name) VALUES ($1,$2) RETURNING id, name', [shopId, name.trim()])).rows[0];
  });
}

async function customerTransactions(shopId, customerId) {
  const { rows } = await db.query(
    `SELECT id, type, amount, note, voided, created_at FROM transactions
     WHERE shop_id = $1 AND customer_id = $2 ORDER BY created_at DESC`, [shopId, customerId]
  );
  return rows.map((r) => ({ ...r, amount: Number(r.amount) }));
}

async function recentTransactions(shopId, limit) {
  const { rows } = await db.query(
    `SELECT t.id, t.type, t.amount, t.note, t.voided, t.created_at, c.name AS customer_name, c.id AS customer_id
     FROM transactions t JOIN customers c ON c.id = t.customer_id
     WHERE t.shop_id = $1 ORDER BY t.created_at DESC LIMIT $2`, [shopId, limit]
  );
  return rows.map((r) => ({ ...r, amount: Number(r.amount) }));
}

async function addTransaction(shopId, { customerName, type, amount, note }) {
  const customer = await findOrCreateCustomer(shopId, customerName);
  const { rows } = await db.query(
    `INSERT INTO transactions (shop_id, customer_id, type, amount, note)
     VALUES ($1,$2,$3,$4,$5) RETURNING id, type, amount, note, created_at`,
    [shopId, customer.id, type, amount, note || '']
  );
  const bal = await getCustomer(shopId, customer.id);
  return {
    transaction: { ...rows[0], amount: Number(rows[0].amount), customer_name: customer.name, customer_id: customer.id },
    balance: bal ? bal.balance : null,
    customer: { id: customer.id, name: customer.name },
  };
}

// Void (not delete) a transaction, keeping the audit trail.
async function voidTransaction(shopId, id) {
  const { rows } = await db.query(
    `UPDATE transactions SET voided = true, voided_at = now()
     WHERE shop_id = $1 AND id = $2 AND voided = false
     RETURNING id, type, amount, customer_id`, [shopId, id]
  );
  return rows[0] ? { ...rows[0], amount: Number(rows[0].amount) } : null;
}

async function voidLast(shopId) {
  const { rows } = await db.query(
    `UPDATE transactions SET voided = true, voided_at = now()
     WHERE id = (SELECT id FROM transactions WHERE shop_id = $1 AND voided = false ORDER BY created_at DESC LIMIT 1)
     RETURNING id, type, amount, customer_id`, [shopId]
  );
  return rows[0] ? { ...rows[0], amount: Number(rows[0].amount) } : null;
}

async function summary(shopId) {
  const { rows } = await db.query(
    `SELECT
       COALESCE(SUM(amount) FILTER (WHERE type='credit'  AND voided=false AND created_at::date = current_date),0)::float8 AS credit_today,
       COALESCE(SUM(amount) FILTER (WHERE type='payment' AND voided=false AND created_at::date = current_date),0)::float8 AS payment_today,
       COUNT(*) FILTER (WHERE voided=false AND created_at::date = current_date) AS count_today
     FROM transactions WHERE shop_id = $1`, [shopId]
  );
  const list = await listCustomers(shopId);
  const owing = list.filter((c) => c.balance > 0);
  return {
    creditToday: Number(rows[0].credit_today),
    paymentToday: Number(rows[0].payment_today),
    countToday: Number(rows[0].count_today),
    totalOutstanding: owing.reduce((s, c) => s + c.balance, 0),
    pendingCustomers: owing.length,
  };
}

async function trend(shopId, days) {
  const { rows } = await db.query(
    `SELECT created_at::date AS day,
            COALESCE(SUM(amount) FILTER (WHERE type='credit'  AND voided=false),0)::float8 AS credit,
            COALESCE(SUM(amount) FILTER (WHERE type='payment' AND voided=false),0)::float8 AS payment
     FROM transactions
     WHERE shop_id = $1 AND created_at >= current_date - ($2::int - 1) * interval '1 day'
     GROUP BY day ORDER BY day`, [shopId, days]
  );
  const byDay = {};
  rows.forEach((r) => { byDay[new Date(r.day).toISOString().slice(0, 10)] = r; });
  const out = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(); d.setDate(d.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    out.push({ day: key, credit: Number(byDay[key]?.credit || 0), payment: Number(byDay[key]?.payment || 0) });
  }
  return out;
}

function mapCustomer(r) {
  return { id: r.id, name: r.name, phone: r.phone, reminderConsent: r.reminder_consent, balance: Number(r.balance) };
}

module.exports = {
  listCustomers, getCustomer, getCustomerByName, findOrCreateCustomer,
  customerTransactions, recentTransactions, addTransaction, voidTransaction, voidLast,
  summary, trend,
};
