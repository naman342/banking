const Joi = require("joi");
const { listAccounts, createAccount } = require("../services/account.service");
const { createAccountBodySchema } = require("../validations/account");

async function getAccounts(req, res) {
  const pageRaw = req.query.page;
  const page = pageRaw === undefined || pageRaw === "" ? 1 : Number(pageRaw);
  if (!Number.isInteger(page) || page < 1) {
    return res.status(400).json({
      success: false,
      message: "page must be a positive integer",
      code: "INVALID_PAGE",
    });
  }

  try {
    const { accounts, page: currentPage, pageSize, total } = await listAccounts(page);
    res.json({
      success: true,
      data: accounts,
      pagination: {
        page: currentPage,
        pageSize,
        total,
        totalPages: Math.ceil(total / pageSize),
      },
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to fetch accounts",
      error: error.message,
    });
  }
}

async function createNewAccount(req, res) {
  try {
    const value = await createAccountBodySchema.validateAsync(req.body, {
      abortEarly: false,
      stripUnknown: true,
    });
    const account = await createAccount(value);
    res.status(201).json({
      success: true,
      data: account,
    });
  } catch (err) {
    if (Joi.isError(err)) {
      return res.status(400).json({
        success: false,
        message: err.details.map((d) => d.message).join("; "),
        code: "VALIDATION_ERROR",
        details: err.details.map((d) => ({
          path: d.path.join(".") || "body",
          message: d.message,
        })),
      });
    }
    res.status(500).json({
      success: false,
      message: err.message || "Failed to create account",
      code: err.code || "CREATE_ACCOUNT_FAILED",
    });
  }
}

module.exports = {
  getAccounts,
  createNewAccount,
};
