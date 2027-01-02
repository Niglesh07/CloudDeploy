"use strict";

const { randomUUID } = require("crypto");
const config = require("../config/env");

/**
 * Security headers (Helmet-equivalent without extra dependencies).
 */
function securityHeaders(req, res, next) {
    const reqId = req.headers["x-request-id"] && String(req.headers["x-request-id"]).length <= 64
        ? String(req.headers["x-request-id"])
        : randomUUID();
    req.id = reqId;
    res.setHeader("X-Request-Id", reqId);
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
    res.setHeader("X-XSS-Protection", "0");
    res.setHeader(
        "Content-Security-Policy",
        "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'"
    );
    res.removeHeader("X-Powered-By");
    next();
}

/**
 * Configurable CORS middleware (same-origin by default when CORS_ORIGIN is empty).
 */
function corsMiddleware(req, res, next) {
    const origin = req.headers.origin;
    if (!origin || !config.corsOrigin) {
        return next();
    }

    const allowed = config.corsOrigin.split(",").map(s => s.trim()).filter(Boolean);
    if (allowed.includes("*") || allowed.includes(origin)) {
        res.setHeader("Access-Control-Allow-Origin", allowed.includes("*") ? "*" : origin);
        res.setHeader("Vary", "Origin");
        res.setHeader("Access-Control-Allow-Methods", "GET,POST,PUT,PATCH,DELETE,OPTIONS");
        res.setHeader("Access-Control-Allow-Headers", "Content-Type,Authorization,X-Admin-Key,X-Request-Id");
        res.setHeader("Access-Control-Max-Age", "600");
    }

    if (req.method === "OPTIONS") {
        return res.status(204).end();
    }
    return next();
}

/**
 * Simple in-memory fixed-window rate limiter per client IP.
 */
function createRateLimiter({ windowMs = config.rateLimitWindowMs, max = config.rateLimitMax } = {}) {
    const hits = new Map();

    // Periodic cleanup so memory never grows unbounded
    const cleanup = setInterval(() => {
        const now = Date.now();
        for (const [key, entry] of hits.entries()) {
            if (entry.resetAt <= now) hits.delete(key);
        }
    }, Math.max(windowMs, 30_000));
    if (typeof cleanup.unref === "function") cleanup.unref();

    return (req, res, next) => {
        // Never throttle /health so probes and Jenkins verification always succeed
        if (req.path === "/health") return next();

        const ip = req.ip || req.socket?.remoteAddress || "unknown";
        const now = Date.now();
        let entry = hits.get(ip);

        if (!entry || entry.resetAt <= now) {
            entry = { count: 0, resetAt: now + windowMs };
            hits.set(ip, entry);
        }

        entry.count += 1;
        res.setHeader("X-RateLimit-Limit", String(max));
        res.setHeader("X-RateLimit-Remaining", String(Math.max(0, max - entry.count)));
        res.setHeader("X-RateLimit-Reset", String(Math.ceil(entry.resetAt / 1000)));

        if (entry.count > max) {
            return res.status(429).json({
                ok: false,
                message: "Too many requests. Please try again later.",
                error: { code: "RATE_LIMITED", message: "Too many requests" }
            });
        }
        return next();
    };
}

module.exports = {
    securityHeaders,
    corsMiddleware,
    createRateLimiter
};
