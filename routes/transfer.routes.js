const express = require("express");
const { createTransfer, reverseTransfer } = require("../controllers/transfer.controller");

const transferRouter = express.Router();


/**
 * @openapi
 * /api/transfers/createTransfer:
 *   post:
 *     tags:
 *       - Transfers
 *     summary: Transfer funds between two accounts
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/TransferRequest'
 *     responses:
 *       201:
 *         description: Transfer completed
 *       400:
 *         description: Validation error
 *       404:
 *         description: Account not found
 *       422:
 *         description: Insufficient funds
 *       500:
 *         description: Transfer failed
 */
transferRouter.post("/createTransfer", createTransfer);

/**
 * @openapi
 * /api/transfers/reverseTransfer:
 *   post:
 *     tags:
 *       - Transfers
 *     summary: Reverse a completed transfer by transaction id naman
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/ReverseTransferRequest'
 *     responses:
 *       201:
 *         description: Reversal completed (or idempotent replay)
 *       400:
 *         description: Validation error
 *       404:
 *         description: Transaction not found
 *       422:
 *         description: Not reversible / already reversed / insufficient funds
 *       500:
 *         description: Reversal failed
 */
transferRouter.post("/reverseTransfer", reverseTransfer);

module.exports = transferRouter;
