const { pool } = require("../mysql.connection");
const {
  getAccountsForUpdate,
  debitAccount,
  creditAccount,
} = require("./account.dao");
const {
  insertTransferSuccessAudit,
  insertTransferFailureAudit,
  insertReversalSuccessAudit,
  insertReversalFailureAudit,
} = require("./audit.dao");

async function executeTransfer(sourceAccountId, destinationAccountId, amount, requestId) {
  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    const [existingByRequest] = await connection.query(
      "SELECT id, type, source_account_id, destination_account_id, amount, status, request_id, parent_id, reverses_transaction_id, created_at FROM transactions WHERE request_id = ? LIMIT 1 FOR UPDATE",
      [requestId]
    );
    if (existingByRequest.length > 0) {
      await connection.commit();
      return { success: true, transaction: existingByRequest[0], idempotent: true };
    }

    const lockIds = [sourceAccountId, destinationAccountId].sort((a, b) => a - b);
    const accounts = await getAccountsForUpdate(connection, lockIds);

    if (accounts.length !== 2) {
      const err = new Error("One or both accounts not found");
      err.code = "ACCOUNT_NOT_FOUND";
      throw err;
    }

    const source = accounts.find((account) => account.id === sourceAccountId);
    if (!source || source.balance < amount || source.max_send_limit < amount) {
      const err = new Error("Insufficient funds for source account");
      err.code = "INSUFFICIENT_FUNDS";
      throw err;
    }
    const destination = accounts.find((account) => account.id === destinationAccountId);
    const newBalance = amount + destination.balance;
   
    if (!destination  || destination.max_hold_limit < newBalance) {
      const err = new Error("Insufficient funds for destination account");
      err.code = "Destination account cannot hold this amount";
      throw err;
    }

    await debitAccount(connection, sourceAccountId, amount);
    await creditAccount(connection, destinationAccountId, amount);
    const [transactionInsert] = await connection.query(
      "INSERT INTO transactions (type, source_account_id, destination_account_id, amount, status, request_id) VALUES (?, ?, ?, ?, ?, ?)",
      ["transfer", sourceAccountId, destinationAccountId, amount, "completed", requestId]
    );
    const [transactionRows] = await connection.query(
      "SELECT id, type, source_account_id, destination_account_id, amount, status, request_id, parent_id, reverses_transaction_id, created_at FROM transactions WHERE id = ?",
      [transactionInsert.insertId]
    );
    await insertTransferSuccessAudit(
      connection,
      sourceAccountId,
      destinationAccountId,
      amount,
      requestId
    );

    await connection.commit();
    return { success: true, transaction: transactionRows[0] };
  } catch (error) {
    await connection.rollback();

    try {
      await insertTransferFailureAudit(
        connection,
        sourceAccountId,
        destinationAccountId,
        amount,
        error.code,
        error.message,
        requestId
      );
    } catch (_ignored) {
      // Intentionally ignore audit insert failures in error path.
    }

    throw error;
  } finally {
    connection.release();
  }
}

async function reverseTransfer(originalTransactionId, requestId) {
  const connection = await pool.getConnection();

  let originalTransaction = null;
  try {
    await connection.beginTransaction();

    const [existingRequest] = await connection.query(
      "SELECT rr.reversal_transaction_id, t.id, t.type, t.source_account_id, t.destination_account_id, t.amount, t.status, t.request_id, t.parent_id, t.reverses_transaction_id, t.created_at FROM reversal_requests rr JOIN transactions t ON t.id = rr.reversal_transaction_id WHERE rr.request_id = ? LIMIT 1 FOR UPDATE",
      [requestId]
    );
    if (existingRequest.length > 0) {
      await connection.commit();
      return { success: true, transaction: existingRequest[0], idempotent: true };
    }

    const [originalRows] = await connection.query(
      "SELECT id, type, source_account_id, destination_account_id, amount, status, request_id, parent_id, reverses_transaction_id, created_at FROM transactions WHERE id = ? LIMIT 1 FOR UPDATE",
      [originalTransactionId]
    );
    if (originalRows.length === 0) {
      const err = new Error("Original transaction not found");
      err.code = "TRANSACTION_NOT_FOUND";
      throw err;
    }

    originalTransaction = originalRows[0];
    if (originalTransaction.status !== "completed" || originalTransaction.type !== "transfer") {
      const err = new Error("Only completed transfer transactions can be reversed");
      err.code = "NOT_REVERSIBLE";
      throw err;
    }

    const [existingReverse] = await connection.query(
      "SELECT reversal_transaction_id FROM reversal_requests WHERE original_transaction_id = ? LIMIT 1 FOR UPDATE",
      [originalTransactionId]
    );
    if (existingReverse.length > 0) {
      const err = new Error("Transaction already reversed");
      err.code = "ALREADY_REVERSED";
      throw err;
    }

    const sourceAccountId = originalTransaction.source_account_id;
    const destinationAccountId = originalTransaction.destination_account_id;
    const amount = originalTransaction.amount;

    const lockIds = [sourceAccountId, destinationAccountId].sort((a, b) => a - b);
    const accounts = await getAccountsForUpdate(connection, lockIds);
    if (accounts.length !== 2) {
      const err = new Error("One or both accounts not found");
      err.code = "ACCOUNT_NOT_FOUND";
      throw err;
    }

    const source = accounts.find((account) => account.id === sourceAccountId);
    const destination = accounts.find((account) => account.id === destinationAccountId);

    if (!destination) {
      const err = new Error("Destination account not found for reversal");
      err.code = "ACCOUNT_NOT_FOUND";
      throw err;
    }
    if (destination.balance < amount) {
      const err = new Error(
        "Destination account does not have enough balance to reverse this transfer"
      );
      err.code = "INSUFFICIENT_FUNDS_FOR_REVERSAL";
      throw err;
    }
    if (!source) {
      const err = new Error("Source account not found for reversal");
      err.code = "ACCOUNT_NOT_FOUND";
      throw err;
    }
  
    await debitAccount(connection, destinationAccountId, amount);
    await creditAccount(connection, sourceAccountId, amount);

    const [reversalInsert] = await connection.query(
      "INSERT INTO transactions (type, source_account_id, destination_account_id, amount, status, request_id, parent_id, reverses_transaction_id) VALUES (?, ?, ?, ?, ?, ?, ?, NULL)",
      ["reversal", destinationAccountId, sourceAccountId, amount, "completed", requestId, originalTransactionId]
    );

    await connection.query(
      "UPDATE transactions SET reverses_transaction_id = ? WHERE id = ?",
      [reversalInsert.insertId, originalTransactionId]
    );

    await connection.query(
      "INSERT INTO reversal_requests (original_transaction_id, request_id, reversal_transaction_id) VALUES (?, ?, ?)",
      [originalTransactionId, requestId, reversalInsert.insertId]
    );

    const [reversalRows] = await connection.query(
      "SELECT id, type, source_account_id, destination_account_id, amount, status, request_id, parent_id, reverses_transaction_id, created_at FROM transactions WHERE id = ?",
      [reversalInsert.insertId]
    );

    await insertReversalSuccessAudit(
      connection,
      destinationAccountId,
      sourceAccountId,
      amount,
      requestId
    );

    await connection.commit();
    return { success: true, transaction: reversalRows[0] };
  } catch (error) {
    await connection.rollback();

    try {
      await insertReversalFailureAudit(
        connection,
        originalTransaction ? originalTransaction.destination_account_id : null,
        originalTransaction ? originalTransaction.source_account_id : null,
        originalTransaction ? originalTransaction.amount : null,
        error.code,
        error.message,
        requestId
      );
    } catch (_ignored) {
      // Intentionally ignore audit insert failures in error path.
    }

    throw error;
  } finally {
    connection.release();
  }
}


module.exports = {
  executeTransfer,
  reverseTransfer,
};
