"use strict";

const fs = require("fs");
const path = require("path");
const { randomUUID } = require("crypto");
const config = require("../config/env");

const DEFAULT_PROJECT = {
    id: "proj-clouddeploy-main",
    name: "CloudDeploy",
    slug: "clouddeploy",
    repositoryUrl: `https://github.com/${config.githubRepo}`,
    defaultBranch: config.githubBranch,
    environment: "production",
    description: "Node.js & Express CI/CD task management platform deployed via Jenkins, Docker, EC2, Nginx, and CloudWatch."
};

function createDemoDeployments() {
    const now = Date.now();
    const hoursAgo = h => new Date(now - h * 3_600_000).toISOString();
    return [
        {
            id: "demo-dep-105",
            projectId: DEFAULT_PROJECT.id,
            version: "v1.0.4",
            commitId: "e7f0d66",
            branch: "main",
            environment: "production",
            status: "successful",
            buildNumber: 12,
            triggeredBy: "Demo Seed (Git History Ref)",
            notes: "Sample record referencing historical commit e7f0d66. Live Jenkins integration is required for real builds.",
            startedAt: hoursAgo(6),
            finishedAt: hoursAgo(5.92),
            durationSeconds: 184,
            isDemo: true,
            logs: [
                { timestamp: hoursAgo(6), level: "INFO", message: "[DEMO] Pipeline CloudDeploy-Pipeline #12 started for commit e7f0d66" },
                { timestamp: hoursAgo(5.98), level: "INFO", message: "[DEMO] npm ci completed cleanly" },
                { timestamp: hoursAgo(5.96), level: "INFO", message: "[DEMO] Automated test check passed" },
                { timestamp: hoursAgo(5.94), level: "INFO", message: "[DEMO] Docker image clouddeploy:latest built" },
                { timestamp: hoursAgo(5.92), level: "INFO", message: "[DEMO] Health check /health returned status=UP" }
            ]
        },
        {
            id: "demo-dep-104",
            projectId: DEFAULT_PROJECT.id,
            version: "v1.0.3",
            commitId: "d8b9a92",
            branch: "main",
            environment: "production",
            status: "successful",
            buildNumber: 11,
            triggeredBy: "Demo Seed (Git History Ref)",
            notes: "Sample record referencing historical SSH permission fix commit d8b9a92.",
            startedAt: hoursAgo(26),
            finishedAt: hoursAgo(25.95),
            durationSeconds: 196,
            isDemo: true,
            logs: [
                { timestamp: hoursAgo(26), level: "INFO", message: "[DEMO] SSH key permissions verified on Windows Jenkins agent" },
                { timestamp: hoursAgo(25.95), level: "INFO", message: "[DEMO] Container clouddeploy-app replaced and verified healthy" }
            ]
        },
        {
            id: "demo-dep-103",
            projectId: DEFAULT_PROJECT.id,
            version: "v1.0.2-rc",
            commitId: "1eca68b",
            branch: "main",
            environment: "staging",
            status: "failed",
            buildNumber: 10,
            triggeredBy: "Demo Seed (Git History Ref)",
            notes: "Sample failed deployment illustrating SSH key ACL failure investigation workflow.",
            startedAt: hoursAgo(30),
            finishedAt: hoursAgo(29.97),
            durationSeconds: 74,
            isDemo: true,
            logs: [
                { timestamp: hoursAgo(30), level: "INFO", message: "[DEMO] Build stage succeeded" },
                { timestamp: hoursAgo(29.98), level: "ERROR", message: "[DEMO] scp failed: Permissions for SSH private key are too open" },
                { timestamp: hoursAgo(29.97), level: "WARNING", message: "[DEMO] Deployment marked failed; container unchanged" }
            ]
        },
        {
            id: "demo-dep-102",
            projectId: DEFAULT_PROJECT.id,
            version: "v1.0.1",
            commitId: "6bb77ea",
            branch: "main",
            environment: "development",
            status: "successful",
            buildNumber: 9,
            triggeredBy: "Demo Seed (Git History Ref)",
            notes: "Sample record for local Jenkins container verification on port 3001.",
            startedAt: hoursAgo(52),
            finishedAt: hoursAgo(51.96),
            durationSeconds: 142,
            isDemo: true,
            logs: [
                { timestamp: hoursAgo(52), level: "INFO", message: "[DEMO] Local Docker deployment verified on port 3001" }
            ]
        },
        {
            id: "demo-dep-101",
            projectId: DEFAULT_PROJECT.id,
            version: "v1.0.0",
            commitId: "376e89a",
            branch: "main",
            environment: "development",
            status: "successful",
            buildNumber: 8,
            triggeredBy: "Demo Seed (Git History Ref)",
            notes: "Sample initial application deployment record.",
            startedAt: hoursAgo(96),
            finishedAt: hoursAgo(95.97),
            durationSeconds: 118,
            isDemo: true,
            logs: [
                { timestamp: hoursAgo(96), level: "INFO", message: "[DEMO] Initial CloudDeploy container started" }
            ]
        }
    ];
}

function createInitialNotifications() {
    const now = new Date().toISOString();
    return [
        {
            id: randomUUID(),
            category: "application",
            severity: "success",
            title: "CloudDeploy server initialized",
            message: `Application API started in ${config.nodeEnv} mode. Health check endpoint /health is live.`,
            read: false,
            source: "system",
            createdAt: now
        },
        {
            id: randomUUID(),
            category: "security",
            severity: "warning",
            title: "Administrative action guard active",
            message: config.adminApiKey
                ? "ADMIN_API_KEY is configured. Protected endpoints require authentication."
                : "ADMIN_API_KEY is not configured. Docker and deployment mutations are locked down (fail-closed).",
            read: false,
            source: "auth-guard",
            createdAt: now
        },
        {
            id: randomUUID(),
            category: "infrastructure",
            severity: "info",
            title: "External integrations awaiting configuration",
            message: "Configure AWS, Jenkins, or Docker Engine env vars to replace demo/placeholder views with live telemetry.",
            read: false,
            source: "integrations",
            createdAt: now
        }
    ];
}

/**
 * Local JSON/memory store used when PostgreSQL (DATABASE_URL) is not configured.
 * Tasks remain strictly empty initially so fresh runs match existing CloudDeploy behavior
 * (and tests start cleanly).
 */
class CloudDeployStore {
    constructor() {
        this.useFile = config.storageMode === "file" && !config.databaseUrl;
        this.filePath = config.dataFilePath;
        this.state = {
            projects: [DEFAULT_PROJECT],
            tasks: [],
            deployments: config.allowDemoMode ? createDemoDeployments() : [],
            activityLogs: [],
            notifications: createInitialNotifications()
        };
        if (this.useFile) {
            this.loadFromDisk();
        }
    }

    loadFromDisk() {
        try {
            if (!fs.existsSync(this.filePath)) return;
            const raw = fs.readFileSync(this.filePath, "utf8");
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed.tasks)) this.state.tasks = parsed.tasks;
            if (Array.isArray(parsed.projects) && parsed.projects.length) this.state.projects = parsed.projects;
            if (Array.isArray(parsed.deployments)) {
                this.state.deployments = config.allowDemoMode
                    ? parsed.deployments
                    : parsed.deployments.filter(d => !d.isDemo);
            }
            if (Array.isArray(parsed.activityLogs)) this.state.activityLogs = parsed.activityLogs;
            if (Array.isArray(parsed.notifications)) this.state.notifications = parsed.notifications;
        } catch (err) {
            console.warn("[store] Could not load persisted dev store, starting fresh:", err.message);
        }
    }

    saveToDisk() {
        if (!this.useFile) return;
        try {
            const dir = path.dirname(this.filePath);
            if (!fs.existsSync(dir)) {
                fs.mkdirSync(dir, { recursive: true });
            }
            const tmpPath = `${this.filePath}.tmp`;
            fs.writeFileSync(tmpPath, JSON.stringify(this.state, null, 2), "utf8");
            fs.renameSync(tmpPath, this.filePath);
        } catch (err) {
            console.warn("[store] Failed to persist dev store:", err.message);
        }
    }

    reset(options = { includeDemoDeployments: config.allowDemoMode }) {
        this.state = {
            projects: [DEFAULT_PROJECT],
            tasks: [],
            deployments: options.includeDemoDeployments ? createDemoDeployments() : [],
            activityLogs: [],
            notifications: createInitialNotifications()
        };
    }

    getTasks() {
        return this.state.tasks;
    }

    setTasks(tasks) {
        this.state.tasks = tasks;
        this.saveToDisk();
    }

    getProjects() {
        return this.state.projects;
    }

    getDeployments() {
        return this.state.deployments;
    }

    addDeployment(dep) {
        this.state.deployments.unshift(dep);
        if (this.state.deployments.length > 200) {
            this.state.deployments.length = 200;
        }
        this.saveToDisk();
        return dep;
    }

    getActivityLogs() {
        return this.state.activityLogs;
    }

    addActivity(entry) {
        this.state.activityLogs.unshift(entry);
        if (this.state.activityLogs.length > 300) {
            this.state.activityLogs.length = 300;
        }
        this.saveToDisk();
        return entry;
    }

    getNotifications() {
        return this.state.notifications;
    }

    addNotification(notif) {
        this.state.notifications.unshift(notif);
        if (this.state.notifications.length > 150) {
            this.state.notifications.length = 150;
        }
        this.saveToDisk();
        return notif;
    }

    markNotificationRead(id) {
        const item = this.state.notifications.find(n => n.id === id);
        if (!item) return null;
        item.read = true;
        this.saveToDisk();
        return item;
    }

    markAllNotificationsRead() {
        let count = 0;
        for (const item of this.state.notifications) {
            if (!item.read) {
                item.read = true;
                count += 1;
            }
        }
        this.saveToDisk();
        return count;
    }
}

const store = new CloudDeployStore();

module.exports = {
    store,
    DEFAULT_PROJECT
};
