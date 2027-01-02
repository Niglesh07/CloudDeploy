"use strict";

const crypto = require("crypto");
const config = require("../config/env");
const { sendError } = require("../utils/response");
const { recordAppLog } = require("./logger");

function timingSafeMatch(provided, expected) {
    if (typeof provided !== "string" || typeof expected !== "string") return false;
    const a = Buffer.from(provided, "utf8");
    const b = Buffer.from(expected, "utf8");
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
}

/**
 * Protects sensitive/administrative operations (Docker actions, deployment triggers, log export).
 * Uses timing-safe comparison against server-side ADMIN_API_KEY.
 * When ADMIN_API_KEY is not configured, administrative actions are denied by default (fail closed).
 */
function requireAdmin(actionLabel = "administrative action") {
    return (req, res, next) => {
        if (!config.adminApiKey) {
            recordAppLog("WARNING", `Blocked unauthorized ${actionLabel}: ADMIN_API_KEY is not configured`, "auth-guard");
            return sendError(
                res,
                403,
                `Protected endpoint: configure ADMIN_API_KEY on the server to enable ${actionLabel}.`,
                "ADMIN_AUTH_NOT_CONFIGURED"
            );
        }

        const headerKey = req.headers["x-admin-key"];
        const authHeader = req.headers.authorization;
        const bearerKey = authHeader && authHeader.startsWith("Bearer ")
            ? authHeader.slice(7).trim()
            : "";
        const provided = String(headerKey || bearerKey || "");

        if (!provided || !timingSafeMatch(provided, config.adminApiKey)) {
            recordAppLog("WARNING", `Rejected invalid admin credential for ${actionLabel}`, "auth-guard", {
                ip: req.ip
            });
            return sendError(
                res,
                401,
                "Invalid or missing admin credential. Provide X-Admin-Key or Bearer token.",
                "UNAUTHORIZED"
            );
        }

        req.isAdmin = true;
        return next();
    };
}

module.exports = {
    requireAdmin
};
