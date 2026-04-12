const Joi = require("joi");
const createAccountBodySchema = Joi.object({
    name: Joi.string().trim().min(1).max(120).required().messages({
      "string.empty": "name is required",
      "string.min": "name is required",
      "any.required": "name is required",
    }),
    currency: Joi.string().length(3).pattern(/^[A-Za-z]{3}$/).uppercase().default("INR"),
    balance: Joi.number().integer().min(0).default(0),
    max_hold_limit: Joi.number()
      .integer()
      .min(Joi.ref("balance"))
      .required()
      .messages({
        "any.required": "max_hold_limit is required",
        "number.min": "max_hold_limit must be greater than or equal to balance",
      }),
    max_send_limit: Joi.number().integer().min(0).required().messages({
      "any.required": "max_send_limit is required",
    }),
  });

  module.exports = {  
    createAccountBodySchema,
  };