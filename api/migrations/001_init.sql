-- 001 — multi-tenant schema: shops own customers and transactions.

CREATE TABLE shops (
  id           SERIAL PRIMARY KEY,
  name         TEXT NOT NULL,
  owner_phone  TEXT NOT NULL UNIQUE,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE customers (
  id                SERIAL PRIMARY KEY,
  shop_id           INTEGER NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  name              TEXT NOT NULL,
  phone             TEXT,
  reminder_consent  BOOLEAN NOT NULL DEFAULT false,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- Names are unique per shop, case-insensitive.
CREATE UNIQUE INDEX customers_shop_name_uidx ON customers (shop_id, lower(name));
CREATE INDEX customers_shop_idx ON customers (shop_id);

CREATE TABLE transactions (
  id           SERIAL PRIMARY KEY,
  shop_id      INTEGER NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  customer_id  INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  type         TEXT NOT NULL CHECK (type IN ('credit', 'payment')),
  amount       NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  note         TEXT NOT NULL DEFAULT '',
  -- Entries are immutable; corrections void instead of deleting, so the
  -- financial trail is preserved and auditable.
  voided       BOOLEAN NOT NULL DEFAULT false,
  voided_at    TIMESTAMPTZ,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX tx_shop_idx ON transactions (shop_id);
CREATE INDEX tx_customer_idx ON transactions (customer_id);
CREATE INDEX tx_created_idx ON transactions (created_at);

-- Short-lived OTP codes for phone login (hashed, never stored in clear).
CREATE TABLE otp_codes (
  phone       TEXT PRIMARY KEY,
  code_hash   TEXT NOT NULL,
  expires_at  TIMESTAMPTZ NOT NULL,
  attempts    INTEGER NOT NULL DEFAULT 0
);
