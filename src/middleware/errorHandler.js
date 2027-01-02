"use strict";

const { sendError } = require("../utils/response");
const { recordAppLog } = require("./logger");

function notFoundHandler(req, res) {
    if (req.path.startsWith("/api/")) {
        return sendError(res, 404, `API endpoint not found: ${req.method} ${req.path}`, "NOT_FOUND");
    }
    return sendError(res, 404, "Resource not found", "NOT_FOUND");
}

function errorHandler(err, req, res, _next) {
    // Handle malformed JSON bodies cleanly
    if (err && err.type === "entity.parse.failed") {
        return sendError(res, 400, "Invalid JSON payload in request body", "INVALID_JSON");
    }

    if (err && err.type === "entity.too.large") {
        return sendError(res, 413, "Request payload exceeds allowed size limit", "PAYLOAD_TOO_LARGE");
    }

    const status = err && Number.isInteger(err.status) ? err.status : 500;
    const code = err && err.code ? err.code : status >= 500 ? "INTERNAL_ERROR" : "BAD_REQUEST";
    const message = status >= 500 ? "An unexpected server error occurred" : err.message;

    recordAppLog(
        status >= 500 ? "ERROR" : "WARNING",
        `${code} on ${req.method} ${req.originalUrl}: ${err.message}`,
        "error-handler",
        { requestId: req.id, status }
    );

    if (process.env.NODE_ENV !== "test" && status >= 500) {
        console.error(`[ERROR] ${req.method} ${req.originalUrl}:`, err);
    }

    return sendError(res, status, message, code, err.details);
}

module.exports = {
    notFoundHandler,
    errorHandler
};
