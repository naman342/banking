const { listAccounts: listAccountsDao, createAccount: createAccountDao } = require("../dao/account.dao");

async function listAccounts(page) {
  return listAccountsDao(page);
}

async function createAccount({ name, currency, balance, max_hold_limit, max_send_limit }) {
  return createAccountDao(name, currency, balance, max_hold_limit, max_send_limit);
}

module.exports = {
  listAccounts,
  createAccount,
};
