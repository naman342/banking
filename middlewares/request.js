const { randomUUID } = require("node:crypto");

function readIncomingRequestId(req) {
  const raw = req.get("X-Request-Id");
  if (raw == null) {
    return null;
  }
  const value = Array.isArray(raw) ? raw[0] : raw;
  const trimmed = String(value).trim();
  if (!trimmed || trimmed === "null" || trimmed === "undefined") {
    return null;
  }
  return trimmed;
}

const requestIdMiddleware = (req, res, next) => {
  const id = readIncomingRequestId(req) || randomUUID();
  req.requestId = id;
  res.setHeader("X-Request-Id", id);
  next();
};

module.exports = {
  requestIdMiddleware,
};
