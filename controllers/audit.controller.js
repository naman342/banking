const Joi = require("joi");
const { listAuditLogs } = require("../services/audit.service");
const { auditLogQuerySchema } = require("../validations/audit");

async function getAuditLogs(req, res) {
  try {
    const value = await auditLogQuerySchema.validateAsync(req.query, {
      abortEarly: false,
      stripUnknown: true,
    });

    const { logs, page, pageSize, total } = await listAuditLogs({
      accountNumber: value.accountNumber,
      operationType: value.type && String(value.type).trim() !== "" ? value.type : undefined,
      page: value.page,
    });

    res.json({
      success: true,
      data: logs,
      pagination: {
        page,
        pageSize,
        total,
        totalPages: Math.ceil(total / pageSize),
      },
    });
  } catch (err) {
    if (Joi.isError(err)) {
      return res.status(400).json({
        success: false,
        message: err.details.map((d) => d.message).join("; "),
        code: "VALIDATION_ERROR",
        details: err.details.map((d) => ({
          path: d.path.join(".") || "query",
          message: d.message,
        })),
      });
    }
    res.status(500).json({
      success: false,
      message: err.message || "Failed to fetch audit logs",
      code: err.code || "AUDIT_LIST_FAILED",
    });
  }
}

module.exports = {
  getAuditLogs,
};
