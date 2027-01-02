"use strict";

const config = require("./env");

let pool = null;
let status = {
    engine: config.databaseUrl ? "postgresql" : config.storageMode === "memory" ? "memory" : "file",
    connected: false,
    mode: config.databaseUrl ? "configured" : "development_fallback",
    message: config.databaseUrl
        ? "PostgreSQL connection not yet initialized"
        : config.storageMode === "memory"
            ? "Running with in-memory storage (resets on restart)"
            : "Running with local JSON dev store (configure DATABASE_URL for PostgreSQL)"
};

/**
 * Lazily initializes PostgreSQL pool only when DATABASE_URL is configured.
 * Falls back cleanly with an accurate status message if `pg` is not installed
 * or the database is unreachable.
 */
async function initDatabase() {
    if (!config.databaseUrl) {
        status = {
            engine: config.storageMode === "memory" ? "memory" : "file",
            connected: false,
            mode: "development_fallback",
            message: config.storageMode === "memory"
                ? "Using in-memory storage (STORAGE_MODE=memory)"
                : "Using local JSON dev store (set DATABASE_URL for PostgreSQL)"
        };
        return status;
    }

    try {
        // Optional production dependency: install `pg` when enabling PostgreSQL
        // eslint-disable-next-line global-require
        const { Pool } = require("pg");
        pool = new Pool({
            connectionString: config.databaseUrl,
            max: 10,
            idleTimeoutMillis: 30_000,
            connectionTimeoutMillis: 5_000
        });

        await pool.query("SELECT 1");
        status = {
            engine: "postgresql",
            connected: true,
            mode: "live",
            message: "Connected to PostgreSQL"
        };
    } catch (err) {
        if (pool) {
            try { await pool.end(); } catch { /* ignore */ }
            pool = null;
        }
        status = {
            engine: "postgresql",
            connected: false,
            mode: "error",
            message: err.code === "MODULE_NOT_FOUND"
                ? "DATABASE_URL is set, but `pg` package is not installed. Run `npm install pg`."
                : `PostgreSQL unavailable: ${err.message}`
        };
    }

    return status;
}

function getPool() {
    return pool;
}

function getDatabaseStatus() {
    return { ...status };
}

async function closeDatabase() {
    if (pool) {
        await pool.end();
        pool = null;
        status.connected = false;
    }
}

module.exports = {
    initDatabase,
    getPool,
    getDatabaseStatus,
    closeDatabase
};
