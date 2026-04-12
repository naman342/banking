const { pool } = require("../mysql.connection");

const get_Audit_list_size = 20;

async function listAuditLogs({ accountNumber, operationType, page }) {
  const safePage = Number.isInteger(page) && page >= 1 ? page : 1;
  const offset = (safePage - 1) * get_Audit_list_size;

  const conditions = [];
  const params = [];

  if (accountNumber != null) {
    conditions.push("(source_account_id = ? OR destination_account_id = ?)");
    params.push(accountNumber, accountNumber);
  }

  if (operationType != null && operationType !== "") {
    conditions.push("operation_type = ?");
    params.push(operationType);
  }

  const whereClause = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";

  const [[{ total }]] = await pool.query(
    `SELECT COUNT(*) AS total FROM audit_log ${whereClause}`,
    params
  );

  const [rows] = await pool.query(
    `SELECT id, operation_type, source_account_id, destination_account_id, amount, outcome, error_code, error_message, request_id, occurred_at
     FROM audit_log
     ${whereClause}
     ORDER BY occurred_at DESC, id DESC
     LIMIT ? OFFSET ?`,
    [...params, get_Audit_list_size, offset]
  );

  return {
    logs: rows,
    page: safePage,
    pageSize: get_Audit_list_size,
    total: Number(total),
  };
}

async function insertTransferSuccessAudit(
  connection,
  sourceAccountId,
  destinationAccountId,
  amount,
  requestId
) {
  await connection.query(
    "INSERT INTO audit_log (operation_type, source_account_id, destination_account_id, amount, outcome, request_id) VALUES (?, ?, ?, ?, ?, ?)",
    ["transfer", sourceAccountId, destinationAccountId, amount, "success", requestId || null]
  );
}

async function insertTransferFailureAudit(
  connection,
  sourceAccountId,
  destinationAccountId,
  amount,
  errorCode,
  errorMessage,
  requestId
) {
  await connection.query(
    "INSERT INTO audit_log (operation_type, source_account_id, destination_account_id, amount, outcome, error_code, error_message, request_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    [
      "transfer",
      sourceAccountId || null,
      destinationAccountId || null,
      amount || null,
      "failure",
      errorCode || "TRANSFER_FAILED",
      errorMessage,
      requestId || null,
    ]
  );
}

async function insertReversalSuccessAudit(
  connection,
  sourceAccountId,
  destinationAccountId,
  amount,
  requestId
) {
  await connection.query(
    "INSERT INTO audit_log (operation_type, source_account_id, destination_account_id, amount, outcome, request_id) VALUES (?, ?, ?, ?, ?, ?)",
    ["reversal", sourceAccountId, destinationAccountId, amount, "success", requestId]
  );
}

async function insertReversalFailureAudit(
  connection,
  sourceAccountId,
  destinationAccountId,
  amount,
  errorCode,
  errorMessage,
  requestId
) {
  await connection.query(
    "INSERT INTO audit_log (operation_type, source_account_id, destination_account_id, amount, outcome, error_code, error_message, request_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    [
      "reversal",
      sourceAccountId || null,
      destinationAccountId || null,
      amount || null,
      "failure",
      errorCode || "REVERSAL_FAILED",
      errorMessage,
      requestId || null,
    ]
  );
}

module.exports = {
  get_Audit_list_size,
  listAuditLogs,
  insertTransferSuccessAudit,
  insertTransferFailureAudit,
  insertReversalSuccessAudit,
  insertReversalFailureAudit,
};
