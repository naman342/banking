const Joi = require("joi");

const transactionListQuerySchema = Joi.object({
  accountNumber: Joi.number().integer().min(1).optional(),
  type: Joi.string()
    .trim()
    .lowercase()
    .valid("transfer", "deposit", "withdrawal", "reversal")
    .optional()
    .allow(""),
  page: Joi.number().integer().min(1).default(1),
});

module.exports = {
  transactionListQuerySchema,
};
