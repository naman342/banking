const { pool } = require("../mysql.connection");

const get_Transaction_list_size = 20;

async function listTransactions({ accountNumber, type, page }) {
  const safePage = Number.isInteger(page) && page >= 1 ? page : 1;
  const offset = (safePage - 1) * get_Transaction_list_size;

  const conditions = [];
  const params = [];

  if (accountNumber != null) {
    conditions.push("(source_account_id = ? OR destination_account_id = ?)");
    params.push(accountNumber, accountNumber);
  }

  if (type != null && type !== "") {
    conditions.push("type = ?");
    params.push(type);
  }

  const whereClause = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";

  const [[{ total }]] = await pool.query(
    `SELECT COUNT(*) AS total FROM transactions ${whereClause}`,
    params
  );

  const [rows] = await pool.query(
    `SELECT id, type, source_account_id, destination_account_id, amount, status, failure_reason, request_id, parent_id, reverses_transaction_id, created_at
     FROM transactions
     ${whereClause}
     ORDER BY created_at DESC, id DESC
     LIMIT ? OFFSET ?`,
    [...params, get_Transaction_list_size, offset]
  );

  return {
    transactions: rows,
    page: safePage,
    pageSize: get_Transaction_list_size,
    total: Number(total),
  };
}

module.exports = {
  get_Transaction_list_size,
  listTransactions,
};
