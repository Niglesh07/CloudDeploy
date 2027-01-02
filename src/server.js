"use strict";

const config = require("./config/env");
const { initDatabase, closeDatabase } = require("./config/database");
const { recordAppLog } = require("./middleware/logger");
const { createApp } = require("./app");

async function startServer() {
    const dbStatus = await initDatabase();
    recordAppLog("INFO", `Storage status: ${dbStatus.message}`, "database");

    const app = createApp();
    const server = app.listen(config.port, config.host, () => {
        recordAppLog("INFO", `CloudDeploy listening on http://${config.host}:${config.port} (${config.nodeEnv})`, "bootstrap");
        console.log(`CloudDeploy running on port ${config.port} (${config.nodeEnv})`);
        console.log(`Storage: ${dbStatus.message}`);
    });

    const shutdown = async (signal) => {
        console.log(`[${signal}] Shutting down CloudDeploy gracefully...`);
        server.close(async () => {
            await closeDatabase();
            process.exit(0);
        });
        setTimeout(() => process.exit(1), 10_000).unref();
    };

    process.on("SIGINT", () => shutdown("SIGINT"));
    process.on("SIGTERM", () => shutdown("SIGTERM"));

    return server;
}

if (require.main === module) {
    startServer().catch(err => {
        console.error("Failed to start CloudDeploy:", err);
        process.exit(1);
    });
}

module.exports = { startServer };
