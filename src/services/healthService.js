"use strict";

const os = require("os");
const config = require("../config/env");
const { getDatabaseStatus } = require("../config/database");
const { getContainerStatus } = require("../integrations/docker");
const { getAwsStatusSummary } = require("../integrations/aws");
const { getJenkinsStatus } = require("../integrations/jenkins");
const { getNginxStatus } = require("../integrations/nginx");

function getMemoryMetrics() {
    const procMem = process.memoryUsage();
    const totalOsMem = os.totalmem();
    const freeOsMem = os.freemem();
    const usedOsMem = totalOsMem - freeOsMem;

    return {
        processRssMb: Number((procMem.rss / 1024 / 1024).toFixed(1)),
        processHeapUsedMb: Number((procMem.heapUsed / 1024 / 1024).toFixed(1)),
        processHeapTotalMb: Number((procMem.heapTotal / 1024 / 1024).toFixed(1)),
        systemTotalMb: Number((totalOsMem / 1024 / 1024).toFixed(0)),
        systemFreeMb: Number((freeOsMem / 1024 / 1024).toFixed(0)),
        systemUsedPercent: totalOsMem > 0 ? Number(((usedOsMem / totalOsMem) * 100).toFixed(1)) : 0
    };
}

function getCpuMetrics() {
    const cpus = os.cpus() || [];
    const loadAvg = os.loadavg();
    return {
        cores: cpus.length,
        model: cpus[0]?.model || "unknown",
        loadAvg1m: Number(loadAvg[0].toFixed(2)),
        loadAvg5m: Number(loadAvg[1].toFixed(2)),
        loadAvg15m: Number(loadAvg[2].toFixed(2)),
        platform: process.platform,
        arch: process.arch
    };
}

/**
 * Legacy-compatible /health payload.
 * MUST preserve status: "UP" and message so Jenkinsfile verification continues working.
 */
function getBasicHealth() {
    const uptimeSeconds = Math.floor(process.uptime());
    return {
        status: "UP",
        message: "CloudDeploy application is running",
        version: config.version,
        environment: config.nodeEnv,
        timestamp: new Date().toISOString(),
        uptimeSeconds
    };
}

async function getDetailedHealth() {
    const start = process.hrtime.bigint();
    const [docker, jenkins] = await Promise.all([
        getContainerStatus(),
        getJenkinsStatus()
    ]);
    const aws = getAwsStatusSummary();
    const nginx = getNginxStatus();
    const database = getDatabaseStatus();
    const responseTimeMs = Number((Number(process.hrtime.bigint() - start) / 1e6).toFixed(2));

    return {
        status: "UP",
        message: "CloudDeploy application is running",
        checkedAt: new Date().toISOString(),
        responseTimeMs,
        uptimeSeconds: Math.floor(process.uptime()),
        version: config.version,
        nodeVersion: process.version,
        environment: config.nodeEnv,
        hostname: os.hostname(),
        memory: getMemoryMetrics(),
        cpu: getCpuMetrics(),
        components: {
            application: {
                name: "Express API Server",
                status: "UP",
                mode: "live",
                details: `Listening on port ${config.port} (Node ${process.version})`
            },
            database: {
                name: "Storage / PostgreSQL",
                status: database.engine === "postgresql"
                    ? (database.connected ? "UP" : "DEGRADED")
                    : "DEV_MODE",
                mode: database.mode,
                details: database.message
            },
            docker: {
                name: "Docker Engine",
                status: docker.connected ? "UP" : "NOT_CONNECTED",
                mode: docker.mode,
                details: docker.message
            },
            nginx: {
                name: "Nginx Reverse Proxy",
                status: nginx.connected ? "UP" : "NOT_DETECTED",
                mode: nginx.mode,
                details: nginx.message
            },
            jenkins: {
                name: "Jenkins CI/CD",
                status: jenkins.connected ? "UP" : "NOT_CONFIGURED",
                mode: jenkins.mode,
                details: jenkins.message
            },
            aws: {
                name: "AWS EC2 & CloudWatch",
                status: aws.mode === "configured" ? "CONFIGURED" : "NOT_CONFIGURED",
                mode: aws.mode,
                details: aws.message
            }
        }
    };
}

module.exports = {
    getBasicHealth,
    getDetailedHealth,
    getMemoryMetrics,
    getCpuMetrics
};
