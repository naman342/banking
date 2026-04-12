const path = require("path");
const swaggerJsdoc = require("swagger-jsdoc");

const PORT = Number(process.env.PORT || 3000);

const options = {
  definition: {
    openapi: "3.0.0",
    info: {
      title: "Banking Ledger API",
      version: "1.0.0",
      description: "API documentation for the banking ledger service.",
    },
    servers: [
      {
        url: `http://localhost:${PORT}`,
        description: "Local development server",
      },
    ],
    components: {
      schemas: {
        Account: {
          type: "object",
          properties: {
            id: { type: "integer", example: 1 },
            name: { type: "string", example: "Alice" },
            balance: { type: "integer", example: 10000 },
            max_hold_limit: { type: "integer", example: 1000 },
            max_send_limit: { type: "integer", example: 100000 },
            currency: { type: "string", example: "INR" },
            status: { type: "string", example: "ACTIVE" },
            created_at: { type: "string", format: "date-time" },
            updated_at: { type: "string", format: "date-time" },
          },
        },
        AccountListResponse: {
          type: "object",
          properties: {
            success: { type: "boolean", example: true },
            data: {
              type: "array",
              items: { $ref: "#/components/schemas/Account" },
            },
            pagination: {
              type: "object",
              properties: {
                page: { type: "integer", example: 1 },
                pageSize: { type: "integer", example: 20 },
                total: { type: "integer", example: 42 },
                totalPages: { type: "integer", example: 3 },
              },
            },
          },
        },
        TransferRequest: {
          type: "object",
          required: ["sourceAccountId", "destinationAccountId", "amount"],
          properties: {
            sourceAccountId: { type: "integer", example: 1 },
            destinationAccountId: { type: "integer", example: 2 },
            amount: { type: "integer", example: 500 }
          },
        },
        ReverseTransferRequest: {
          type: "object",
          required: ["transactionId"],
          properties: {
            transactionId: { type: "integer", example: 1 },
          },
        },
        CreateAccountRequest: {
          type: "object",
          required: ["name", "max_hold_limit", "max_send_limit"],
          properties: {
            name: { type: "string", example: "Alice" },
            currency: { type: "string", example: "INR", description: "Optional; defaults to INR." },
            balance: { type: "integer", minimum: 0, default: 0, example: 0 },
            max_hold_limit: {
              type: "integer",
              minimum: 0,
              example: 10000,
              description: "Must be greater than or equal to balance.",
            },
            max_send_limit: { type: "integer", minimum: 0, example: 5000 },
          },
        },
        LoginRequest: {
          type: "object",
          required: ["username", "password"],
          properties: {
            username: { type: "string", example: "naman" },
            password: { type: "string", example: "naman" },
          },
        },
        LoginSuccessResponse: {
          type: "object",
          properties: {
            authenticated: { type: "boolean", example: true },
          },
        },
        LoginFailureResponse: {
          type: "object",
          properties: {
            authenticated: { type: "boolean", example: false },
            message: { type: "string", example: "authentication failed" },
          },
        },
        AuditLog: {
          type: "object",
          properties: {
            id: { type: "integer", example: 1 },
            operation_type: { type: "string", example: "transfer" },
            source_account_id: { type: "integer", nullable: true, example: 1 },
            destination_account_id: { type: "integer", nullable: true, example: 2 },
            amount: { type: "integer", nullable: true, example: 500 },
            outcome: { type: "string", enum: ["success", "failure"], example: "success" },
            error_code: { type: "string", nullable: true },
            error_message: { type: "string", nullable: true },
            request_id: { type: "string", nullable: true },
            occurred_at: { type: "string", format: "date-time" },
          },
        },
        AuditLogListResponse: {
          type: "object",
          properties: {
            success: { type: "boolean", example: true },
            data: {
              type: "array",
              items: { $ref: "#/components/schemas/AuditLog" },
            },
            pagination: {
              type: "object",
              properties: {
                page: { type: "integer", example: 1 },
                pageSize: { type: "integer", example: 20 },
                total: { type: "integer", example: 100 },
                totalPages: { type: "integer", example: 5 },
              },
            },
          },
        },
        Transaction: {
          type: "object",
          properties: {
            id: { type: "integer", example: 1 },
            type: { type: "string", enum: ["transfer", "deposit", "withdrawal", "reversal"], example: "transfer" },
            source_account_id: { type: "integer", nullable: true, example: 1 },
            destination_account_id: { type: "integer", nullable: true, example: 2 },
            amount: { type: "integer", example: 500 },
            status: { type: "string", enum: ["completed", "failed"], example: "completed" },
            failure_reason: { type: "string", nullable: true },
            request_id: { type: "string", example: "req-001" },
            parent_id: {
              type: "integer",
              nullable: true,
              description: "On a reversal row, id of the original transfer being reversed; NULL for other types.",
            },
            reverses_transaction_id: {
              type: "integer",
              nullable: true,
              description:
                "On a completed transfer that was reversed, id of the reversal transaction; NULL otherwise. On reversal rows, NULL (use parent_id).",
            },
            created_at: { type: "string", format: "date-time" },
          },
        },
        TransactionListResponse: {
          type: "object",
          properties: {
            success: { type: "boolean", example: true },
            data: {
              type: "array",
              items: { $ref: "#/components/schemas/Transaction" },
            },
            pagination: {
              type: "object",
              properties: {
                page: { type: "integer", example: 1 },
                pageSize: { type: "integer", example: 20 },
                total: { type: "integer", example: 100 },
                totalPages: { type: "integer", example: 5 },
              },
            },
          },
        },
      },
    },
  },
  // Resolve relative to this file so Swagger works regardless of process.cwd()
  apis: [path.join(__dirname, "routes", "*.js")],
};

const swaggerSpec = swaggerJsdoc(options);

module.exports = swaggerSpec;
