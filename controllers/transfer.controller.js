const Joi = require("joi");
const { createFunds, reverseFunds } = require("../services/transfer.service");
const { createTransferBodySchema, reverseTransferBodySchema } = require("../validations/transfer");

async function createTransfer(req, res) {
  try {
    const value = await createTransferBodySchema.validateAsync(req.body, {
      abortEarly: false,
      stripUnknown: true,
    });
    const result = await createFunds({
      sourceAccountId: Number(value.sourceAccountId),
      destinationAccountId: Number(value.destinationAccountId),
      amount: Number(value.amount),
      requestId: req.requestId,
    });
    res.status(201).json({
      success: true,
      message: "Transfer completed",
      data: result,
    });
  } catch (error) {
    if (Joi.isError(error)) {
      return res.status(400).json({
        success: false,
        message: error.details.map((d) => d.message).join("; "),
        code: "VALIDATION_ERROR",
        details: error.details.map((d) => ({
          path: d.path.join(".") || "body",
          message: d.message,
        })),
      });
    }

    const statusCode =
      error.code === "INVALID_AMOUNT" ||
      error.code === "INVALID_ACCOUNTS" ||
      error.code === "INVALID_ACCOUNT_IDS"
        ? 400
        : error.code === "ACCOUNT_NOT_FOUND"
          ? 404
          : error.code === "INSUFFICIENT_FUNDS"
            ? 422
            : 500;

    res.status(statusCode).json({
      success: false,
      message: error.message || "Transfer failed",
      code: error.code || "TRANSFER_FAILED",
    });
  }
}

async function reverseTransfer(req, res) {
  try {
    const value = await reverseTransferBodySchema.validateAsync(req.body, {
      abortEarly: false,
      stripUnknown: true,
    });
    const requestId = req.requestId;
    const result = await reverseFunds({
      originalTransactionId: Number(value.transactionId),
      requestId,
    });

    res.status(201).json({
      success: true,
      message: result.idempotent ? "Reversal already processed" : "Reversal completed",
      data: result,
    });
  } catch (error) {
    if (Joi.isError(error)) {
      return res.status(400).json({
        success: false,
        message: error.details.map((d) => d.message).join("; "),
        code: "VALIDATION_ERROR",
        details: error.details.map((d) => ({
          path: d.path.join(".") || "body",
          message: d.message,
        })),
      });
    } 
    const statusCode =
      error.code === "INVALID_TRANSACTION_ID"
        ? 400
        : error.code === "TRANSACTION_NOT_FOUND" || error.code === "ACCOUNT_NOT_FOUND"
          ? 404
          : error.code === "NOT_REVERSIBLE"
            ? 422
            : error.code === "ALREADY_REVERSED"
              ? 422
              : error.code === "INSUFFICIENT_FUNDS_FOR_REVERSAL"
                ? 422
                : 500;

    res.status(statusCode).json({
      success: false,
      message: error.message || "Reversal failed",
      code: error.code || "REVERSAL_FAILED",
    });
  }
}

module.exports = {
  createTransfer,
  reverseTransfer,
};
