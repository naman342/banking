const express = require("express");
const { getAuditLogs } = require("../controllers/audit.controller");

const auditRouter = express.Router();

/**
 * @openapi
 * /api/audit/logs:
 *   get:
 *     tags:
 *       - Audit
 *     summary: List audit log entries (paginated)
 *     description: >
 *       Optional `accountNumber` matches rows where that account id appears as
 *       source or destination. Optional `type` filters `operation_type` (transfer or reversal).
 *       Results are always paginated.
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
 *           enum: [transfer, reversal]
 *         description: Filter by operation_type
 *       - in: query
 *         name: page
 *         required: false
 *         schema:
 *           type: integer
 *           minimum: 1
 *           default: 1
 *     responses:
 *       200:
 *         description: Audit logs fetched
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/AuditLogListResponse'
 *       400:
 *         description: Invalid query parameters
 *       500:
 *         description: Server error
 */
auditRouter.get("/logs", getAuditLogs);

module.exports = auditRouter;
