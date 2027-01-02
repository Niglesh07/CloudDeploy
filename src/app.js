"use strict";

const path = require("path");
const express = require("express");
const config = require("./config/env");
const { securityHeaders, corsMiddleware, createRateLimiter } = require("./middleware/security");
const { requestLogger } = require("./middleware/logger");
const { notFoundHandler, errorHandler } = require("./middleware/errorHandler");
const healthController = require("./controllers/healthController");
const taskRoutes = require("./routes/tasks");
const platformRoutes = require("./routes/platform");

function createApp() {
    const app = express();

    if (config.trustProxy) {
        app.set("trust proxy", 1);
    }

    // Security & observability middleware
    app.use(securityHeaders);
    app.use(corsMiddleware);
    app.use(createRateLimiter());
    app.use(express.json({ limit: "256kb" }));
    app.use(requestLogger);

    // 1. Legacy Health Check API (required by Jenkinsfile & EC2 Nginx checks)
    app.get("/health", healthController.getHealth);

    // 2. Legacy-compatible Task API
    app.use("/api/tasks", taskRoutes);

    // 3. CloudDeploy Platform APIs
    app.use("/api", platformRoutes);

    // 4. Static Frontend
    const publicDir = path.resolve(__dirname, "..", "public");
    app.use(express.static(publicDir, {
        extensions: ["html"],
        maxAge: config.nodeEnv === "production" ? "1h" : 0
    }));

    // SPA fallback for non-API GET requests (Express 5 safe — avoids wildcard '*')
    app.use((req, res, next) => {
        if (req.method === "GET" && !req.path.startsWith("/api/") && req.path !== "/health") {
            return res.sendFile(path.join(publicDir, "index.html"));
        }
        return next();
    });

    // 404 & centralized error handler
    app.use(notFoundHandler);
    app.use(errorHandler);

    return app;
}

module.exports = { createApp };
