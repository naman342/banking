const express = require("express");
const { postLogin } = require("../controllers/auth.controller");

const authRouter = express.Router();

/**
 * @openapi
 * /api/auth/login:
 *   post:
 *     tags:
 *       - Auth
 *     summary: Login with username and password
 *     description: Returns authenticated true when username and password are both "naman"; otherwise authentication failed.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/LoginRequest'
 *           example:
 *             username: naman
 *             password: naman
 *     responses:
 *       200:
 *         description: Credentials match
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/LoginSuccessResponse'
 *       401:
 *         description: Authentication failed
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/LoginFailureResponse'
 */
authRouter.post("/login", postLogin);

module.exports = authRouter;
