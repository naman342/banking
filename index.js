require("dotenv").config();

const express = require("express");
const cors = require("cors");
const swaggerUi = require("swagger-ui-express");
const { ensureDatabaseExists, testConnection, runMigrations } = require("./mysql.connection");
const apiRouter = require("./routes");
const swaggerSpec = require("./swagger");
const { requestIdMiddleware } = require("./middlewares/request");
const app = express();
const PORT = Number(process.env.PORT || 3000);

app.use(requestIdMiddleware);

function corsOriginOption() {
  const raw = process.env.CORS_ORIGIN;
  if (!raw || raw === "*") {
    return true;
  }
  return raw.split(",").map((s) => s.trim());
}

app.use(
  cors({
    origin: corsOriginOption(),
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "X-Request-Id"],
    exposedHeaders: ["X-Request-Id"],
  })
);
app.use(express.json());

app.get("/", (_req, res) => {
  res.json({
    message: "Banking API is running",
  });
});

app.use("/api-docs", swaggerUi.serve, swaggerUi.setup(swaggerSpec));
app.use("/api", apiRouter);

async function startServer() {
  try {
    await ensureDatabaseExists();
    await testConnection();
    console.log("MySQL connected successfully");
    await runMigrations();
    console.log("Database tables are ready");

    app.listen(PORT, () => {
      console.log(`Server running on http://localhost:${PORT}`);
    });
  } catch (error) {
    console.error("Failed to start server:", error.message);
    process.exit(1);
  }
}

startServer();
