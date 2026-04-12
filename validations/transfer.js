const Joi = require("joi");

const createTransferBodySchema = Joi.object({
  sourceAccountId: Joi.number().integer().min(1).required().messages({
    "any.required": "sourceAccountId is required",
    "number.base": "sourceAccountId must be a number",
  }),
  destinationAccountId: Joi.number()
    .integer()
    .min(1)
    .not(Joi.ref("sourceAccountId"))
    .required()
    .messages({
      "any.required": "destinationAccountId is required",
      "number.base": "destinationAccountId must be a number",
      "any.invalid": "sourceAccountId and destinationAccountId must not be the same",
    }),
  amount: Joi.number().integer().min(1).required().messages({
    "any.required": "amount is required",
    "number.base": "amount must be a number",
  }),
});

const reverseTransferBodySchema = Joi.object({
  transactionId: Joi.number().integer().min(1).required().messages({
    "any.required": "transactionId is required",
    "number.base": "transactionId must be a number",
  }),
});

module.exports = {
  createTransferBodySchema,
  reverseTransferBodySchema,
};
