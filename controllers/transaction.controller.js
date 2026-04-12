const Joi = require("joi");
const { listTransactions } = require("../services/transaction.service");
const { transactionListQuerySchema } = require("../validations/transaction");

async function getTransactions(req, res) {
  try {
    const value = await transactionListQuerySchema.validateAsync(req.query, {
      abortEarly: false,
      stripUnknown: true,
    });

    const { transactions, page, pageSize, total } = await listTransactions({
      accountNumber: value.accountNumber,
      type: value.type && String(value.type).trim() !== "" ? value.type : undefined,
      page: value.page,
    });

    res.json({
      success: true,
      data: transactions,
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
      message: err.message || "Failed to fetch transactions",
      code: err.code || "TRANSACTION_LIST_FAILED",
    });
  }
}

module.exports = {
  getTransactions,
};
