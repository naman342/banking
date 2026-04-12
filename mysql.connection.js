const mysql = require("mysql2/promise");

function resolveDbName() {
  const raw = process.env.DB_NAME || "banking";
  if (!/^[a-zA-Z0-9_]+$/.test(raw)) {
    throw new Error("DB_NAME must be alphanumeric or underscore only");
  }
  return raw;
}

const dbName = resolveDbName();

const serverConfig = {
  host: process.env.DB_HOST || "localhost",
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
};

const pool = mysql.createPool({
  ...serverConfig,
  database: dbName,
  waitForConnections: true,
  connectionLimit: Number(process.env.DB_POOL_SIZE || 10),
  queueLimit: 0,
});

/**
 * Connects without a default schema so CREATE DATABASE works when DB_NAME does not exist yet.
 * Requires CREATE privilege on *.* (or a DBA must create the schema once).
 */
async function ensureDatabaseExists() {
  const conn = await mysql.createConnection(serverConfig);
  try {
    await conn.query(`CREATE DATABASE IF NOT EXISTS \`${dbName}\``);
  } catch (error) {
    if (error.errno === 1044 || error.errno === 1142) {
      console.error(
        `Could not auto-create database "${dbName}" (missing privilege). Create it as MySQL root, then grant access: CREATE DATABASE IF NOT EXISTS \`${dbName}\`; GRANT ALL PRIVILEGES ON \`${dbName}\`.* TO '${process.env.DB_USER || "your_user"}'@'localhost'; FLUSH PRIVILEGES;`
      );
    }
    throw error;
  } finally {
    await conn.end();
  }
}

async function testConnection() {
  const connection = await pool.getConnection();
  try {
    await connection.ping();
  } catch (error) {
    if (error.errno === 1044) {
      console.error(
        `MySQL denied access to database "${dbName}". As root: GRANT ALL PRIVILEGES ON \`${dbName}\`.* TO '${process.env.DB_USER || "your_user"}'@'localhost'; FLUSH PRIVILEGES;`
      );
    }
    if (error.errno === 1049) {
      console.error(
        `Unknown database "${dbName}". Startup runs ensureDatabaseExists() first; if this still appears, the create step failed or was skipped.`
      );
    }
    throw error;
  } finally {
    connection.release();
  }
}

async function runMigrations() {
  const connection = await pool.getConnection();
  try {
    console.log("Running migrations...");
    await connection.query(`
      CREATE TABLE IF NOT EXISTS accounts (
        id BIGINT PRIMARY KEY AUTO_INCREMENT,
        name VARCHAR(120) NOT NULL,
        balance BIGINT NOT NULL DEFAULT 0,
        max_hold_limit BIGINT NOT NULL DEFAULT 0,
        max_send_limit BIGINT NOT NULL DEFAULT 0,
        status ENUM('ACTIVE', 'BLOCKED', 'CLOSED') DEFAULT 'ACTIVE',
        currency CHAR(3) NOT NULL DEFAULT 'INR',
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        CHECK (balance >= 0),
        CHECK (max_hold_limit >= 0),
        CHECK (max_send_limit >= 0)
      ) ENGINE=InnoDB;
    `);

    await connection.query(`
      CREATE TABLE IF NOT EXISTS transactions (
        id BIGINT PRIMARY KEY AUTO_INCREMENT,
        type ENUM('transfer','deposit','withdrawal','reversal') NOT NULL,
        source_account_id BIGINT NULL,
        destination_account_id BIGINT NULL,
        amount BIGINT NOT NULL,
        status ENUM('completed','failed') NOT NULL,
        failure_reason VARCHAR(255) NULL,
        request_id VARCHAR(80) NOT NULL,
        parent_id BIGINT NULL,
        reverses_transaction_id BIGINT NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT fk_mov_src FOREIGN KEY (source_account_id) REFERENCES accounts(id),
        CONSTRAINT fk_mov_dst FOREIGN KEY (destination_account_id) REFERENCES accounts(id),
        CONSTRAINT fk_tx_parent FOREIGN KEY (parent_id) REFERENCES transactions(id),
        CONSTRAINT fk_tx_reverses FOREIGN KEY (reverses_transaction_id) REFERENCES transactions(id),
        CONSTRAINT uq_mov_request UNIQUE (request_id),
        CONSTRAINT uq_tx_reverse_once UNIQUE (reverses_transaction_id),
        CHECK (amount > 0)
      ) ENGINE=InnoDB;
    `);

    await connection.query(`
      CREATE TABLE IF NOT EXISTS audit_log (
        id BIGINT PRIMARY KEY AUTO_INCREMENT,
        operation_type VARCHAR(40) NOT NULL,
        source_account_id BIGINT NULL,
        destination_account_id BIGINT NULL,
        amount BIGINT NULL,
        outcome ENUM('success','failure') NOT NULL,
        error_code VARCHAR(64) NULL,
        error_message VARCHAR(255) NULL,
        request_id VARCHAR(80) NULL,
        request_payload JSON NULL,
        occurred_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_audit_occurred (occurred_at),
        INDEX idx_audit_request (request_id)
      ) ENGINE=InnoDB;
    `);

    await connection.query(`
      CREATE TABLE IF NOT EXISTS reversal_requests (
        original_transaction_id BIGINT NOT NULL,
        request_id VARCHAR(80) NOT NULL,
        reversal_transaction_id BIGINT NOT NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (original_transaction_id),
        UNIQUE KEY uq_reversal_request (request_id),
        CONSTRAINT fk_rr_original FOREIGN KEY (original_transaction_id) REFERENCES transactions(id),
        CONSTRAINT fk_rr_reversal FOREIGN KEY (reversal_transaction_id) REFERENCES transactions(id)
      ) ENGINE=InnoDB;
    `);
  } finally {
    connection.release();
  }
}

module.exports = {
  pool,
  dbName,
  ensureDatabaseExists,
  testConnection,
  runMigrations,
};
