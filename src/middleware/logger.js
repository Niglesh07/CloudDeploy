"use strict";

const { randomUUID } = require("crypto");
const { redactSecrets } = require("../utils/sanitize");

const MAX_APP_LOGS = 500;
const appLogs = [];

function recordAppLog(level, message, component = "express-api", meta = {}) {
    const entry = {
        id: randomUUID(),
        timestamp: new Date().toISOString(),
        source: "application",
        component,
        level: String(level || "INFO").toUpperCase(),
        message: redactSecrets(String(message || "")),
        meta
    };
    appLogs.unshift(entry);
    if (appLogs.length > MAX_APP_LOGS) {
        appLogs.length = MAX_APP_LOGS;
    }
    return entry;
}

function getAppLogs() {
    return [...appLogs];
}

function clearAppLogs() {
    appLogs.length = 0;
}

/**
 * Structured HTTP request logger that feeds the live Application Logs viewer.
 */
function requestLogger(req, res, next) {
    const start = process.hrtime.bigint();

    res.on("finish", () => {
        const durationMs = Number(process.hrtime.bigint() - start) / 1e6;
        const level = res.statusCode >= 500 ? "ERROR" : res.statusCode >= 400 ? "WARNING" : "INFO";
        const path = redactSecrets(req.originalUrl || req.url);

        // Avoid noisy polling spam for static assets in the log buffer
        const isStatic = /\.(css|js|png|jpg|jpeg|svg|ico|woff2?)$/i.test(path.split("?")[0]);
        if (!isStatic) {
            recordAppLog(
                level,
                `${req.method} ${path} -> ${res.statusCode} (${durationMs.toFixed(1)}ms)`,
                "http-server",
                {
                    requestId: req.id,
                    method: req.method,
                    path: path.split("?")[0],
                    statusCode: res.statusCode,
                    durationMs: Number(durationMs.toFixed(2))
                }
            );
        }

        if (process.env.NODE_ENV !== "test" && !isStatic && path !== "/health") {
            console.log(
                `[${new Date().toISOString()}] ${level} ${req.method} ${path} ${res.statusCode} ${durationMs.toFixed(1)}ms`
            );
        }
    });

    next();
}

module.exports = {
    requestLogger,
    recordAppLog,
    getAppLogs,
    clearAppLogs
};
