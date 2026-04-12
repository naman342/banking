const { randomUUID } = require("node:crypto");
const { executeTransfer, reverseTransfer } = require("../dao/transfer.dao");

async function createFunds({ sourceAccountId, destinationAccountId, amount, requestId }) {


  return executeTransfer(
    sourceAccountId,
    destinationAccountId,
    amount,
    requestId || randomUUID()
  );
}

async function reverseFunds({ originalTransactionId, requestId }) {
 
  return reverseTransfer(originalTransactionId, String(requestId).trim());
}

module.exports = {
  createFunds,
  reverseFunds,
};
