const Joi = require("joi");

const auditLogQuerySchema = Joi.object({
  accountNumber: Joi.number().integer().min(1).optional(),
  type: Joi.string().trim().lowercase().valid("transfer", "reversal").optional().allow(""),
  page: Joi.number().integer().min(1).default(1),
});

module.exports = {
  auditLogQuerySchema,
};
