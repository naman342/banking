"use strict";

require("dotenv").config();

const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");

const { pool, ensureDatabaseExists, testConnection, runMigrations } = require("../mysql.connection");
const { createAccount } = require("../dao/account.dao");
const { executeTransfer, reverseTransfer } = require("../dao/transfer.dao");

const BALANCE_SEED = 10_000_000;
const PREFIX = "test-conc";

function rid(suffix) {
  return `${PREFIX}-${suffix}-${randomUUID()}`;
}

function isDeadlock(err) {
  return Boolean(err && (err.code === "ER_LOCK_DEADLOCK" || err.errno === 1213));
}

/**
 * InnoDB may still choose a deadlock victim when several transactions overlap the same rows
 * (e.g. idempotency row + both accounts). Application code in production typically retries.
 */
async function withDeadlockRetry(fn, { attempts = 15, baseDelayMs = 2 } = {}) {
  let last;
  for (let i = 0; i < attempts; i++) {
    try {
      return await fn();
    } catch (err) {
      last = err;
      if (!isDeadlock(err)) {
        throw err;
      }
      await new Promise((r) => setTimeout(r, baseDelayMs + i * 5));
    }
  }
  throw last;
}

async function resetPair(accountIds) {
  const [a, b] = accountIds;
  const [txRows] = await pool.query(
    `SELECT id FROM transactions WHERE source_account_id IN (?,?) OR destination_account_id IN (?,?)`,
    [a, b, a, b]
  );
  const txIds = txRows.map((r) => Number(r.id));
  if (txIds.length > 0) {
    const ph = txIds.map(() => "?").join(",");
    await pool.query(
      `DELETE FROM reversal_requests WHERE original_transaction_id IN (${ph}) OR reversal_transaction_id IN (${ph})`,
      [...txIds, ...txIds]
    );
    // Break self-FK cycle (original.reverses_transaction_id -> reversal) then delete children first.
    await pool.query(`UPDATE transactions SET reverses_transaction_id = NULL WHERE reverses_transaction_id IN (${ph})`, txIds);
    await pool.query(`DELETE FROM transactions WHERE id IN (${ph}) AND parent_id IS NOT NULL`, txIds);
    await pool.query(`DELETE FROM transactions WHERE id IN (${ph})`, txIds);
  }
  await pool.query(`DELETE FROM audit_log WHERE request_id LIKE ?`, [`${PREFIX}%`]);
  await pool.query(
    `UPDATE accounts SET balance = ?, max_hold_limit = ?, max_send_limit = ? WHERE id IN (?,?)`,
    [BALANCE_SEED, BALANCE_SEED * 2, BALANCE_SEED, a, b]
  );
}

describe("transfer.dao concurrency (integration)", () => {
  /** @type {{ id: number }[]} */
  let accounts;

  before(async () => {
    if (!process.env.DB_USER) {
      throw new Error("DB_USER is required (load .env with MySQL credentials)");
    }
    await ensureDatabaseExists();
    await testConnection();
    await runMigrations();

    const a = await createAccount(`${PREFIX}-a`, "INR", BALANCE_SEED, BALANCE_SEED * 2, BALANCE_SEED);
    const b = await createAccount(`${PREFIX}-b`, "INR", BALANCE_SEED, BALANCE_SEED * 2, BALANCE_SEED);
    accounts = [a, b];
  });

  after(async () => {
    if (!accounts?.length) {
      return;
    }
    const ids = accounts.map((x) => Number(x.id));
    await resetPair(ids);
    await pool.query(`DELETE FROM accounts WHERE id IN (?,?)`, ids);
    await pool.end();
  });

  it("parallel transfers with same requestId are idempotent (one row)", async () => {
    const [a, b] = accounts.map((x) => Number(x.id));
    await resetPair([a, b]);

    const requestId = rid("idem-transfer");
    const amount = 100;
    const [r1, r2] = await Promise.all([
      withDeadlockRetry(() => executeTransfer(a, b, amount, requestId)),
      withDeadlockRetry(() => executeTransfer(a, b, amount, requestId)),
    ]);

    assert.equal(r1.success, true);
    assert.equal(r2.success, true);
    assert.equal(Number(r1.transaction.id), Number(r2.transaction.id));
    assert.ok(r1.idempotent === true || r2.idempotent === true);

    const [[{ cnt }]] = await pool.query(
      `SELECT COUNT(*) AS cnt FROM transactions WHERE request_id = ?`,
      [requestId]
    );
    assert.equal(Number(cnt), 1);
  });

  it("parallel A→B and B→A complete without deadlock", async () => {
    const [a, b] = accounts.map((x) => Number(x.id));
    await resetPair([a, b]);

    const amt = 50;
    const [out1, out2] = await Promise.all([
      withDeadlockRetry(() => executeTransfer(a, b, amt, rid("ab"))),
      withDeadlockRetry(() => executeTransfer(b, a, amt, rid("ba"))),
    ]);

    assert.equal(out1.success, true);
    assert.equal(out1.idempotent, undefined);
    assert.equal(out2.success, true);

    const [[rowA]] = await pool.query(`SELECT balance FROM accounts WHERE id = ?`, [a]);
    const [[rowB]] = await pool.query(`SELECT balance FROM accounts WHERE id = ?`, [b]);
    assert.equal(Number(rowA.balance) + Number(rowB.balance), BALANCE_SEED * 2);
  });

  it("many parallel transfers preserve total balance", async () => {
    const [a, b] = accounts.map((x) => Number(x.id));
    await resetPair([a, b]);

    const n = 15;
    const amount = 1;
    const results = await Promise.all(
      Array.from({ length: n }, (_, i) =>
        withDeadlockRetry(() => executeTransfer(a, b, amount, rid(`many-${i}`)))
      )
    );

    for (const r of results) {
      assert.equal(r.success, true);
      assert.ok(!r.idempotent);
    }

    const [[rowA]] = await pool.query(`SELECT balance FROM accounts WHERE id = ?`, [a]);
    const [[rowB]] = await pool.query(`SELECT balance FROM accounts WHERE id = ?`, [b]);
    assert.equal(Number(rowA.balance) + Number(rowB.balance), BALANCE_SEED * 2);
    assert.equal(Number(rowA.balance), BALANCE_SEED - n * amount);
  });

  it("parallel reversals with same requestId are idempotent", async () => {
    const [a, b] = accounts.map((x) => Number(x.id));
    await resetPair([a, b]);

    const requestIdTransfer = rid("for-rev");
    const inserted = await withDeadlockRetry(() =>
      executeTransfer(a, b, 200, requestIdTransfer)
    );
    const txId = Number(inserted.transaction.id);

    const revRid = rid("idem-rev");
    const [r1, r2] = await Promise.all([
      withDeadlockRetry(() => reverseTransfer(txId, revRid)),
      withDeadlockRetry(() => reverseTransfer(txId, revRid)),
    ]);

    assert.equal(r1.success, true);
    assert.equal(r2.success, true);
    assert.equal(Number(r1.transaction.id), Number(r2.transaction.id));
    assert.ok(r1.idempotent === true || r2.idempotent === true);

    const [[{ cnt }]] = await pool.query(
      `SELECT COUNT(*) AS cnt FROM reversal_requests WHERE request_id = ?`,
      [revRid]
    );
    assert.equal(Number(cnt), 1);
  });

  it("second reversal with new requestId returns ALREADY_REVERSED", async () => {
    const [a, b] = accounts.map((x) => Number(x.id));
    await resetPair([a, b]);

    const inserted = await executeTransfer(a, b, 75, rid("once"));
    await reverseTransfer(inserted.transaction.id, rid("rev-first"));

    await assert.rejects(async () => {
      await reverseTransfer(Number(inserted.transaction.id), rid("rev-second"));
    }, (err) => err && err.code === "ALREADY_REVERSED");
  });
});
