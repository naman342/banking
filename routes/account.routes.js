const express = require("express");
const { getAccounts, createNewAccount } = require("../controllers/account.controller");

const accountRouter = express.Router();

/**
 * @openapi
 * /api/accounts:
 *   get:
 *     tags:
 *       - Accounts
 *     summary: List accounts (paginated)
 *     parameters:
 *       - in: query
 *         name: page
 *         required: false
 *         schema:
 *           type: integer
 *           minimum: 1
 *           default: 1
 *         description: Page number (1-based). Page size is fixed by the server.
 *     responses:
 *       200:
 *         description: Accounts fetched successfully
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/AccountListResponse'
 *       400:
 *         description: Invalid page
 *       500:
 *         description: Failed to fetch accounts
 */
accountRouter.get("/", getAccounts);

/**
 * @openapi
 * /api/accounts:
 *   post:
 *     tags:
 *       - Accounts
 *     summary: Create a new account
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/CreateAccountRequest'
 *     responses:
 *       201:
 *         description: Account created successfully
 *       400:
 *         description: Validation error
 *       500:
 *         description: Failed to create account
 */
accountRouter.post("/", createNewAccount);

module.exports = accountRouter;
