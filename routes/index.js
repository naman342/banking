const express = require("express");
const accountRouter = require("./account.routes");
const transferRouter = require("./transfer.routes");
const authRouter = require("./auth.routes");
const auditRouter = require("./audit.routes");
const transactionRouter = require("./transaction.routes");
const { pool } = require("../mysql.connection");

const apiRouter = express.Router();

/**
 * @openapi
 * /api/health/db:
 *   get:
 *     tags:
 *       - Health
 *     summary: Check database connectivity
 *     responses:
 *       200:
 *         description: Database is healthy
 *       500:
 *         description: Database check failed
 */
apiRouter.get("/health/db", async (_req, res) => {
  try {
    const [rows] = await pool.query("SELECT 1 AS ok");
    res.json({ status: "ok", db: rows[0] });
  } catch (error) {
    res.status(500).json({
      status: "error",
      message: "Database check failed",
      error: error.message,
    });
  }
});

apiRouter.use("/accounts", accountRouter);
apiRouter.use("/transfers", transferRouter);
apiRouter.use("/auth", authRouter);
apiRouter.use("/audit", auditRouter);
apiRouter.use("/transactions", transactionRouter);

module.exports = apiRouter;
