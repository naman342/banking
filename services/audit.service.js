const { listAuditLogs: listAuditLogsDao } = require("../dao/audit.dao");

async function listAuditLogs(filters) {
  return listAuditLogsDao(filters);
}

module.exports = {
  listAuditLogs,
};
