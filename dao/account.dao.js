const { pool } = require("../mysql.connection");

const get_Accounts_list_size = 20;

async function listAccounts(page) {
  const safePage = Number.isInteger(page) && page >= 1 ? page : 1;
  const offset = (safePage - 1) * get_Accounts_list_size;
  const [[{ total }]] = await pool.query("SELECT COUNT(*) AS total FROM accounts");
  const [rows] = await pool.query(
    "SELECT id, name, balance, max_hold_limit, max_send_limit, currency, created_at, updated_at FROM accounts ORDER BY id ASC LIMIT ? OFFSET ?",
    [get_Accounts_list_size, offset]
  );
  return {
    accounts: rows,
    page: safePage,
    pageSize: get_Accounts_list_size,
    total: Number(total),
  };
}

async function createAccount(name, currency, balance, max_hold_limit, max_send_limit) {
  const [result] = await pool.query(
    "INSERT INTO accounts (name, balance, max_hold_limit, max_send_limit, currency) VALUES (?, ?, ?, ?, ?)",
    [name, balance, max_hold_limit, max_send_limit, currency]
  );

  const [rows] = await pool.query(
    "SELECT id, name, balance, max_hold_limit, max_send_limit, currency, created_at, updated_at FROM accounts WHERE id = ?",
    [result.insertId]
  );
  return rows[0];
}

async function getAccountsForUpdate(connection, accountIds) {
  const [rows] = await connection.query(
    "SELECT id, balance, max_hold_limit, max_send_limit FROM accounts WHERE id IN (?, ?) FOR UPDATE",
    accountIds
  );
  return rows;
}

async function debitAccount(connection, accountId, amount) {
  await connection.query("UPDATE accounts SET balance = balance - ? WHERE id = ?", [
    amount,
    accountId,
  ]);
}

async function creditAccount(connection, accountId, amount) {
  await connection.query("UPDATE accounts SET balance = balance +  ? WHERE id = ?", [
    amount,
    accountId,
  ]);
}

module.exports = {
  get_Accounts_list_size,
  listAccounts,
  createAccount,
  getAccountsForUpdate,
  debitAccount,
  creditAccount,
};
