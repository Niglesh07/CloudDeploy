"use strict";

/**
 * Consistent JSON API response helpers for new CloudDeploy v2 endpoints.
 * Legacy endpoints (/health, /api/tasks) keep their exact original response shapes.
 */
function sendSuccess(res, data, status = 200, meta = {}) {
    const payload = {
        ok: true,
        data,
        ...(Object.keys(meta).length ? { meta } : {})
    };
    return res.status(status).json(payload);
}

function sendError(res, status, message, code = "ERROR", details = undefined) {
    const payload = {
        ok: false,
        error: {
            code,
            message,
            ...(details !== undefined ? { details } : {})
        },
        message // Backwards-compatible field for clients checking data.message
    };
    return res.status(status).json(payload);
}

class AppError extends Error {
    constructor(status, message, code = "APP_ERROR", details = undefined) {
        super(message);
        this.name = "AppError";
        this.status = status;
        this.code = code;
        this.details = details;
    }
}

module.exports = {
    sendSuccess,
    sendError,
    AppError
};
