# BoliLedger — Voice-First Business Memory for India

**Links** — [Code (GitHub)](https://github.com/bobby-nandigam/BoliLedger) · [Demo video (YouTube)](https://youtube.com/shorts/YQT1_UBgwQ0) · [Pitch deck (PDF)](pitch/BoliLedger-Pitch.pdf)

A production-shaped, multi-tenant, fully Dockerized application. Indian
shopkeepers **sign in with their phone** and **speak** in Telugu, Hindi or
English (mixed is fine) to record customer credit (*udhaar*), payments and
balances. Every money entry is **repeated back and confirmed** before saving;
unclear amounts/names trigger a re-ask instead of a guess.

## Architecture

```
┌────────────┐     /api/*      ┌───────────────┐      SQL      ┌──────────────┐
│   web       │ ─────────────▶ │   api          │ ───────────▶ │   db          │
│ nginx + PWA │  reverse-proxy │ Node/Express   │   pg pool    │ PostgreSQL 16 │
│ SPA shell   │ ◀───────────── │ REST + NLU     │ ◀─────────── │ migrations +  │
└────────────┘                 │ JWT auth, RBAC │               │ seed on boot  │
  :8080                         └───────────────┘              └──────────────┘
```

- **web** — mobile-first SPA (vanilla, no build), installable **PWA** with an
  offline app shell (service worker). Web Speech API for live speech-in and
  spoken replies; light/dark theme; custom SVG icon set.
- **api** — Node 20 + Express, layered (`config / db / auth / services /
  routes`). Owns all business logic and the NLU. **Phone-OTP → JWT** sessions,
  **multi-tenant** (every row scoped to a shop), helmet, rate-limited auth,
  pino logging, input validation, graceful shutdown, liveness + readiness.
- **db** — PostgreSQL 16. **Versioned migrations** run on boot (tracked in
  `schema_migrations`); an idempotent **demo shop** is seeded on first start.

### Real-world decisions
- **Multi-tenant**: data is isolated per shop; the JWT carries `shopId` and
  every query is scoped to it.
- **Audit-safe money**: transactions are immutable and **voided**, never hard
  deleted, so the financial trail is preserved. Balances exclude voided rows.
- **Reminders with consent**: a per-customer consent flag gates reminders; the
  API returns a templated, multilingual message and a **WhatsApp `wa.me`** deep
  link (no paid SMS gateway required).

## Run it

```bash
cd ~/BoliLedger
cp .env.example .env     # optional — defaults work
docker compose up --build
```

Open **http://localhost:8080** in **Chrome**. On the login screen tap
**“Try the demo shop”** (the demo OTP is auto-filled), or enter any 10-digit
number — in demo mode the code is shown on screen. Allow the mic when prompted.

Reset everything (including data): `docker compose down -v`.

## Voice commands (tap the mic, pick a language top-right)

| You say | Result |
|---|---|
| "Ramesh took groceries worth 350 rupees on credit today" | Confirm → save ₹350 credit |
| "Ramesh paid 200 rupees" | Record a ₹200 payment |
| "How much does Ramesh owe me?" | Speaks his balance |
| "Ramesh ne 300 rupees udhaar liya" (Hindi) | Save a ₹300 credit |
| "Ramesh ki balance entha?" (Telugu) | Speaks his balance |
| "Who has pending payments?" | Lists everyone who owes |
| "That was wrong, delete it" | Voids the last entry |

Tap any customer for their **ledger, consent toggle, WhatsApp reminder, and CSV
statement**.

## REST API (all `/api/*` except auth require a Bearer token)

| Method | Path | Purpose |
|---|---|---|
| GET  | `/api/health` · `/api/ready` | Liveness · readiness |
| POST | `/api/auth/request-otp` | Start phone login `{phone}` |
| POST | `/api/auth/verify-otp` | `{phone, code}` → JWT + shop |
| GET  | `/api/customers` | Customers with live balances |
| POST | `/api/customers` | Add `{name, phone?}` |
| GET  | `/api/customers/:id` | Customer + their ledger |
| PATCH| `/api/customers/:id` | Update `{reminderConsent?, phone?}` |
| GET  | `/api/customers/:id/reminder?lang=` | Consented reminder + wa.me link |
| GET  | `/api/customers/:id/statement.csv` | CSV statement |
| GET  | `/api/transactions?limit=` | Recent transactions |
| POST | `/api/transactions` | Record `{customerName, type, amount, note?}` |
| DELETE | `/api/transactions/:id` | Void an entry |
| POST | `/api/transactions/undo` | Void the most recent |
| POST | `/api/transactions/interpret` | **Core**: sentence → intent/draft/answer |
| GET  | `/api/summary` · `/api/trend?days=` | Today's totals · daily chart data |

## Tests

```bash
cd api && npm install
# NLU unit tests always run; API integration tests run when a DB is reachable:
DATABASE_URL=postgres://boli:boli_secret@localhost:5432/boliledger npm test
```
Covers: NLU (13 spec cases), auth gating, OTP login, multi-tenant scoping,
balance recompute, audit-safe void, reminder consent gate, validation, CSV.

## Production notes
- Set a strong `JWT_SECRET` and `EXPOSE_OTP=false`, then implement
  `sendOtp()` in `api/src/auth.js` with a real SMS provider (MSG91 / Gupshup /
  Twilio). Everything else is already provider-agnostic.
- Speech recognition uses the browser Web Speech API (Chrome routes audio to
  Google). All data, logic and NLU are on-device; swap the recognizer in
  `web/public/app.js` (`startListening`) for Whisper.cpp / Vosk to go fully
  offline.
