"use strict";

const fs = require("fs");
const path = require("path");

/**
 * Lightweight .env loader (no external dependency required).
 * Existing process.env variables always take precedence.
 */
function loadDotEnv() {
    const envPath = path.resolve(process.cwd(), ".env");
    if (!fs.existsSync(envPath)) return;

    try {
        const content = fs.readFileSync(envPath, "utf8");
        for (const rawLine of content.split(/\r?\n/)) {
            const line = rawLine.trim();
            if (!line || line.startsWith("#")) continue;

            const eqIndex = line.indexOf("=");
            if (eqIndex <= 0) continue;

            const key = line.slice(0, eqIndex).trim();
            let value = line.slice(eqIndex + 1).trim();

            if (
                (value.startsWith('"') && value.endsWith('"')) ||
                (value.startsWith("'") && value.endsWith("'"))
            ) {
                value = value.slice(1, -1);
            }

            if (process.env[key] === undefined) {
                process.env[key] = value;
            }
        }
    } catch (err) {
        console.warn("[config] Could not read .env file:", err.message);
    }
}

loadDotEnv();

function toBool(val, fallback = false) {
    if (val === undefined || val === null || val === "") return fallback;
    return ["true", "1", "yes", "on"].includes(String(val).toLowerCase());
}

function toInt(val, fallback) {
    const parsed = Number.parseInt(val, 10);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

const config = Object.freeze({
    appName: "CloudDeploy",
    version: require("../../package.json").version || "1.0.0",
    nodeEnv: process.env.NODE_ENV || "development",
    port: toInt(process.env.PORT, 3000),
    host: process.env.HOST || "0.0.0.0",
    corsOrigin: process.env.CORS_ORIGIN || "",
    trustProxy: toBool(process.env.TRUST_PROXY, false),

    // Rate limiting
    rateLimitWindowMs: toInt(process.env.RATE_LIMIT_WINDOW_MS, 60_000),
    rateLimitMax: toInt(process.env.RATE_LIMIT_MAX, 300),

    // Storage (postgresql when DATABASE_URL is set, json file or memory in dev)
    databaseUrl: process.env.DATABASE_URL || "",
    storageMode: process.env.STORAGE_MODE || (process.env.DATABASE_URL ? "postgres" : "file"),
    dataFilePath: process.env.DATA_FILE_PATH || path.resolve(process.cwd(), "data", "clouddeploy-store.json"),

    // Security / Admin guard for sensitive operations
    adminApiKey: process.env.ADMIN_API_KEY || "",
    allowDockerActions: toBool(process.env.ALLOW_DOCKER_ACTIONS, false),
    allowDemoMode: toBool(process.env.ALLOW_DEMO_MODE, true),

    // Docker integration (socket or HTTP engine URL, never shell exec)
    dockerSocket: process.env.DOCKER_SOCKET || (process.platform === "win32" ? "//./pipe/docker_engine" : "/var/run/docker.sock"),
    dockerHost: process.env.DOCKER_HOST || "",
    dockerTimeoutMs: toInt(process.env.DOCKER_TIMEOUT_MS, 3000),

    // AWS EC2 & CloudWatch (server-side only; NEVER sent to frontend)
    awsRegion: process.env.AWS_REGION || process.env.AWS_DEFAULT_REGION || "",
    awsInstanceId: process.env.AWS_EC2_INSTANCE_ID || "",
    awsInstanceType: process.env.AWS_EC2_INSTANCE_TYPE || "",
    awsAvailabilityZone: process.env.AWS_AVAILABILITY_ZONE || "",
    awsPublicIp: process.env.AWS_EC2_PUBLIC_IP || "",
    awsCloudWatchDashboard: process.env.AWS_CLOUDWATCH_DASHBOARD || "CloudDeploy-Monitoring-Dashboard",
    awsCloudWatchAlarm: process.env.AWS_CLOUDWATCH_ALARM || "CloudDeploy-High-CPU",
    hasAwsEnvCredentials: Boolean(
        process.env.AWS_ACCESS_KEY_ID && process.env.AWS_SECRET_ACCESS_KEY
    ),
    useAwsIamRole: toBool(process.env.AWS_USE_IAM_ROLE, false),

    // Jenkins CI/CD integration (server-side only)
    jenkinsUrl: (process.env.JENKINS_URL || "").replace(/\/+$/, ""),
    jenkinsJob: process.env.JENKINS_JOB || "CloudDeploy-Pipeline",
    jenkinsUser: process.env.JENKINS_USER || "",
    jenkinsApiToken: process.env.JENKINS_API_TOKEN || "",

    // GitHub integration (server-side only)
    githubRepo: process.env.GITHUB_REPO || "Niglesh07/CloudDeploy",
    githubBranch: process.env.GITHUB_BRANCH || "main",
    githubToken: process.env.GITHUB_TOKEN || "",

    // Nginx log paths (optional read-only inspection)
    nginxAccessLogPath: process.env.NGINX_ACCESS_LOG || "/var/log/nginx/access.log",
    nginxErrorLogPath: process.env.NGINX_ERROR_LOG || "/var/log/nginx/error.log",
    nginxStatusUrl: process.env.NGINX_STATUS_URL || "",
    nginxEnabled: toBool(process.env.NGINX_ENABLED, false)
});

module.exports = config;
