# Banking ledger API

Small Express + MySQL service for accounts, transfers, reversals, audit and read-only listing. The interesting part is keeping balances sane when two people hit the API at the same time: we lean on InnoDB row locks and one DB transaction per transfer, not on clever in-memory locking.

This doc is what I’d hand a reviewer: how to run it, how the schema gets created, how to poke concurrency yourself, and where we cut corners on purpose.

---

## What you need installed

- **Node.js** (18+ is fine; we’re on CommonJS + `mysql2` + Express 5)
- **MySQL 8** (InnoDB, foreign keys, `CHECK` constraints — don’t try this on MyISAM)

---

## Configuration (`.env`)

Create a `.env` in the project root. Nothing exotic:

| Variable | Purpose |
|----------|---------|
| `DB_HOST` | MySQL host (default `localhost`) |
| `DB_PORT` | Port (default `3306`) |
| `DB_USER` | User that can use the database |
| `DB_PASSWORD` | Password |
| `DB_NAME` | Database name — letters, numbers, underscore only |
| `PORT` | HTTP port (default `3000`) |
| `DB_POOL_SIZE` | Optional pool size (default `10`) |
| `CORS_ORIGIN` | Optional. Comma-separated origins, or leave unset / `*` for “reflect request origin” (handy with Vite on another port) |

The app user needs normal DML on `DB_NAME`. Startup also tries **`CREATE DATABASE IF NOT EXISTS`** using the same credentials; that only works if MySQL allows that user to create schemas. If not, create the database as `root` once and `GRANT ALL ON yourdb.* TO 'youruser'@'localhost';`.

---

## Install and run

```bash
cd banking
npm install
npm start
# same as: node index.js
```

You should see MySQL connect, migrations log, then something like `Server running on http://localhost:3000`.

There is no separate “migration CLI”. On every boot we run `runMigrations()` in `mysql.connection.js`: it issues `CREATE TABLE IF NOT EXISTS …` for `accounts`, `transactions`, `audit_log`, `reversal_requests`. **That does not alter existing tables** if you change columns later — for local dev the honest workflow is: drop the database (or drop the tables) when the schema moves, then start the app again.

**API docs:** Swagger UI at `http://localhost:PORT/api-docs` (spec is built from JSDoc in `routes/*.js` + bits in `swagger.js`).

**Health:** `GET /api/health/db` — quick “can I talk to MySQL?” check.

---

## Money and units (assumptions we’re not hiding)

We’re not building a multi-currency product here. **Currency defaults to INR** on accounts. Amounts on transfers are **integers in the smallest unit you configure** (think paise if you treat 100 = 1 INR). The API and DB don’t convert for you — whatever you send is what moves. If that’s wrong for your demo, fix the client, not the ledger.

---

## Main HTTP surface (high level)

Mounted under `/api`:

| Area | Notes |
|------|--------|
| **Accounts** | `GET /accounts` paginated; `POST /accounts` with Joi validation on the controller |
| **Transfers** | `POST /transfers/createTransfer` — body: `sourceAccountId`, `destinationAccountId`, `amount` (see Swagger) |
| **Reversals** | `POST /transfers/reverseTransfer` — body includes `transactionId` of the original transfer |
| **Transactions** | `GET /transactions` — filters + pagination (read model) |
| **Audit** | `GET /audit/logs` — filters + pagination |
| **Auth** | `POST /auth/login` — demo-style fixed user check |

Exact shapes and examples live in Swagger — don’t duplicate them here or they’ll drift.

---

## Design: transfers, locking, reversals

**Transfer path (`dao/transfer.dao.js`):**

1. Open a connection, `BEGIN`.
2. Look for an existing row with the same **`request_id`** (idempotency hook inside the DB). The HTTP layer currently generates a **new UUID per transfer** in the service unless you wire a client-supplied key through — so today, two identical HTTP calls are **two different transfers**, not a retry. The `request_id` machinery is there so *if* you pass the same id twice (e.g. worker retry), the second attempt returns the first result without double-spending.
3. Lock the two account rows in **deterministic order** (`sort` on the two ids) and `SELECT … FOR UPDATE`. That avoids deadlocks when thread A locks account 1 then 2 and thread B tries 2 then 1.
4. Check balances / limits, then debit/credit, insert `transactions`, audit on success, `COMMIT`.

**Reversals:** only completed **transfers**; `reversal_requests` enforces “one reversal per original transaction”. Reversal rows get **`parent_id`** pointing at the original transfer; the original row gets **`reverses_transaction_id`** pointing at the new reversal row (so you can walk both directions in SQL).

**Why two tables (`transactions` vs `audit_log`):** `transactions` is the ledger you join on for “what moved money”. `audit_log` is append-only-ish noise for success/failure forensics (including failures that never got a committed transfer row).

**Trade-offs we accepted:**

- **No Flyway/Liquibase** — just `CREATE TABLE IF NOT EXISTS`. Fine for a class project or internal spike; painful when you evolve columns in production without dropping.
- **Schema validation split:** some rules in Joi (HTTP), some in MySQL `CHECK`, some only in DAO. Reviewers: look at all three if you’re auditing invariants.
- **CORS defaults** are permissive in dev on purpose so a Vite front on `:5173` doesn’t waste an afternoon.

---

## Testing concurrency (no magic test suite in repo)

There isn’t a checked-in Jest suite for “two transfers at once”. Here’s how to exercise the behaviour you actually care about.

### 1. Prep data

Create two accounts with enough balance and limits for the amounts you’ll use (via `POST /api/accounts` or SQL — your call). Note their numeric `id`s.

### 2. Parallel transfers (same pair of accounts)

The row locks should serialize these; you should not see negative balances or “lost” money if you sum balances before/after.

```bash
BASE=http://localhost:3000
# run a few times in parallel — adjust IDs and amount
for i in 1 2 3 4 5; do
  curl -s -X POST "$BASE/api/transfers/createTransfer" \
    -H "Content-Type: application/json" \
    -d '{"sourceAccountId":1,"destinationAccountId":2,"amount":10}' &
done
wait
```

Then `GET /api/transactions` or query MySQL and sanity-check balances.

### 3. Optional: load generator

If you have [`hey`](https://github.com/rakyll/hey) or `ab`:

```bash
hey -n 500 -c 20 -m POST -T application/json \
  -d '{"sourceAccountId":1,"destinationAccountId":2,"amount":1}' \
  http://localhost:3000/api/transfers/createTransfer
```

Watch MySQL (`SHOW PROCESSLIST`, slow log) and your app logs. Expect mostly 201s until balances run dry, then 422/500 depending on path.

### 4. Idempotency (advanced)

The DAO is written so a **second call with the same `request_id`** returns the first transaction (`idempotent: true` in the payload). The **public POST body today does not expose `request_id`**, so you won’t see that from curl unless you change the API to accept a client idempotency key. Worth calling out so nobody assumes HTTP-level dedupe exists without that wiring.

---

## Project layout (where to look)

| Path | Role |
|------|------|
| `index.js` | Express app, CORS, Swagger, startup order |
| `mysql.connection.js` | Pool, `ensureDatabaseExists`, `runMigrations` |
| `routes/` | Routers + OpenAPI JSDoc blocks |
| `controllers/` | HTTP + Joi entry |
| `services/` | Thin orchestration |
| `dao/` | SQL and transactions |
| `validations/` | Joi schemas |
| `swagger.js` | Shared OpenAPI components |

---

## If something won’t start

- **“Unknown database”** — first run should create it via `ensureDatabaseExists`; if your user can’t `CREATE DATABASE`, create it manually and fix grants.
- **“Access denied … to database”** — grants, not Node. `GRANT ALL ON dbname.* TO 'user'@'localhost';`
- **Swagger empty** — we fixed glob paths to be relative to `swagger.js`; if you still see an empty spec, check you’re not starting Node with a weird cwd.
- **Schema mismatch after a git pull** — drop and recreate the DB in dev, or hand-write an `ALTER` yourself; we’re not auto-migrating alters.

That’s the lot. If you extend idempotency to the HTTP layer or add proper migration files, update this README in the same PR so the next person doesn’t guess.
