"use strict";

const fs = require("fs");
const config = require("../config/env");
const { redactSecrets } = require("../utils/sanitize");

function readTailLines(filePath, maxLines = 100) {
    if (!filePath || !fs.existsSync(filePath)) {
        return { exists: false, lines: [] };
    }
    try {
        const content = fs.readFileSync(filePath, "utf8");
        const lines = content
            .split(/\r?\n/)
            .filter(Boolean)
            .slice(-maxLines)
            .map(l => redactSecrets(l));
        return { exists: true, lines };
    } catch (err) {
        return { exists: false, lines: [], error: err.message };
    }
}

function getNginxLogs(type = "both", maxLines = 100) {
    const safeMax = Math.min(Math.max(Number.parseInt(maxLines, 10) || 100, 10), 500);
    const access = type === "error" ? { exists: false, lines: [] } : readTailLines(config.nginxAccessLogPath, safeMax);
    const error = type === "access" ? { exists: false, lines: [] } : readTailLines(config.nginxErrorLogPath, safeMax);

    const hasLiveLogs = access.exists || error.exists;
    return {
        mode: hasLiveLogs ? "live" : "not_configured",
        accessPath: config.nginxAccessLogPath,
        errorPath: config.nginxErrorLogPath,
        accessLines: access.lines,
        errorLines: error.lines,
        message: hasLiveLogs
            ? "Reading local Nginx log files."
            : "Nginx log files are not accessible on this host (typical on local Windows dev)."
    };
}

function getNginxStatus() {
    const accessReadable = fs.existsSync(config.nginxAccessLogPath);
    const errorReadable = fs.existsSync(config.nginxErrorLogPath);
    const detected = config.nginxEnabled || accessReadable || errorReadable;
    return {
        mode: detected ? "live" : "not_configured",
        connected: accessReadable || errorReadable,
        accessLogAvailable: accessReadable,
        errorLogAvailable: errorReadable,
        message: detected
            ? "Nginx logs/proxy detected on host."
            : "Nginx runs on the EC2 Linux host (not detected locally)."
    };
}

module.exports = {
    getNginxLogs,
    getNginxStatus
};
