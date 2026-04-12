const { listTransactions: listTransactionsDao } = require("../dao/transaction.dao");

async function listTransactions(filters) {
  return listTransactionsDao(filters);
}

module.exports = {
  listTransactions,
};
