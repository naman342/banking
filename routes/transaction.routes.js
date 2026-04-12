const express = require("express");
const { getTransactions } = require("../controllers/transaction.controller");

const transactionRouter = express.Router();

/**
 * @openapi
 * /api/transactions:
 *   get:
 *     tags:
 *       - Transactions
 *     summary: List ledger transactions (paginated)
 *     description: >
 *       Optional `accountNumber` matches rows where that account id appears as source or destination.
 *       Optional `type` filters the transaction `type` enum. Results are always paginated.
 *     parameters:
 *       - in: query
 *         name: accountNumber
 *         required: false
 *         schema:
 *           type: integer
 *           minimum: 1
 *         description: Account id; matches source_account_id OR destination_account_id
 *       - in: query
 *         name: type
 *         required: false
 *         schema:
 *           type: string
 *           enum: [transfer, deposit, withdrawal, reversal]
 *         description: Filter by transaction type
 *       - in: query
 *         name: page
 *         required: false
 *         schema:
 *           type: integer
 *           minimum: 1
 *           default: 1
 *     responses:
 *       200:
 *         description: Transactions fetched
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/TransactionListResponse'
 *       400:
 *         description: Invalid query parameters
 *       500:
 *         description: Server error
 */
transactionRouter.get("/", getTransactions);

module.exports = transactionRouter;
