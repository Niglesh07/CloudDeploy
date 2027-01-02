"use strict";

const { randomUUID } = require("crypto");
const config = require("../config/env");
const { store, DEFAULT_PROJECT } = require("../models/store");
const jenkins = require("../integrations/jenkins");
const { AppError } = require("../utils/response");
const { logActivity, createNotification } = require("./activityService");

const DEPLOYMENT_STATES = [
    "pending",
    "building",
    "testing",
    "deploying",
    "successful",
    "failed",
    "cancelled"
];

function listDeployments({ environment, status, search } = {}) {
    let items = [...store.getDeployments()];
    if (environment && environment !== "all") {
        items = items.filter(d => d.environment === environment);
    }
    if (status && status !== "all") {
        items = items.filter(d => d.status === status);
    }
    if (search) {
        const q = String(search).toLowerCase();
        items = items.filter(d =>
            (d.version || "").toLowerCase().includes(q) ||
            (d.commitId || "").toLowerCase().includes(q) ||
            (d.branch || "").toLowerCase().includes(q) ||
            (d.notes || "").toLowerCase().includes(q)
        );
    }
    return {
        mode: jenkins.isConfigured() ? "hybrid" : (items.some(d => d.isDemo) ? "demo" : "live"),
        jenkinsConfigured: jenkins.isConfigured(),
        items,
        summary: getDeploymentStats()
    };
}

function getDeploymentById(id) {
    const dep = store.getDeployments().find(d => d.id === id);
    if (!dep) {
        throw new AppError(404, "Deployment not found", "DEPLOYMENT_NOT_FOUND");
    }
    return dep;
}

function getDeploymentStats() {
    const items = store.getDeployments();
    const counts = {
        total: items.length,
        successful: 0,
        failed: 0,
        pending: 0,
        building: 0,
        testing: 0,
        deploying: 0,
        cancelled: 0,
        demoCount: 0
    };
    for (const d of items) {
        if (counts[d.status] !== undefined) counts[d.status] += 1;
        if (d.isDemo) counts.demoCount += 1;
    }
    counts.successRate = (counts.successful + counts.failed) > 0
        ? Math.round((counts.successful / (counts.successful + counts.failed)) * 100)
        : 0;
    return counts;
}

/**
 * Triggers a deployment request.
 * HONESTY RULE: Never fabricate a "successful" deployment when Jenkins/CI is not connected.
 * Records a `pending` deployment request when not connected and returns HTTP 503 with clear status,
 * or triggers info log explaining CI/CD integration is required.
 */
async function triggerDeployment(payload, actor = "admin") {
    const now = new Date().toISOString();
    const nextBuild = store.getDeployments().reduce((max, d) => Math.max(max, d.buildNumber || 0), 0) + 1;

    if (!jenkins.isConfigured()) {
        const dep = {
            id: randomUUID(),
            projectId: DEFAULT_PROJECT.id,
            version: payload.version || `pending-${nextBuild}`,
            commitId: payload.commitId || null,
            branch: payload.branch || config.githubBranch,
            environment: payload.environment || "staging",
            status: "pending",
            buildNumber: nextBuild,
            triggeredBy: actor,
            notes: payload.notes || "Queued manually, awaiting Jenkins CI/CD integration (no real deployment executed).",
            startedAt: now,
            finishedAt: null,
            durationSeconds: null,
            isDemo: false,
            logs: [
                { timestamp: now, level: "INFO", message: `Deployment request recorded for ${payload.environment} (branch: ${payload.branch || config.githubBranch})` },
                { timestamp: now, level: "WARNING", message: "Jenkins is not configured on the backend. No container build or EC2 deployment was executed." }
            ]
        };
        store.addDeployment(dep);

        logActivity({
            actor,
            category: "deployment",
            action: "Queued deployment (CI/CD not configured)",
            target: `${dep.version} → ${dep.environment}`,
            severity: "warning",
            details: { deploymentId: dep.id, executed: false }
        });

        createNotification({
            category: "deployment",
            severity: "warning",
            title: "Deployment queued — Jenkins required",
            message: `${dep.version} (${dep.environment}) is pending. Configure JENKINS_URL and credentials to execute real builds.`,
            source: "deployments"
        });

        throw new AppError(
            503,
            "No live CI/CD runner (Jenkins) is configured. Request was recorded as PENDING — no real deployment was executed.",
            "CICD_NOT_CONFIGURED",
            { deployment: dep }
        );
    }

    // Real Jenkins build trigger via remote API when configured
    const headers = {};
    if (config.jenkinsUser && config.jenkinsApiToken) {
        headers.Authorization = `Basic ${Buffer.from(`${config.jenkinsUser}:${config.jenkinsApiToken}`).toString("base64")}`;
    }

    const triggerUrl = `${config.jenkinsUrl}/job/${encodeURIComponent(config.jenkinsJob)}/build`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    try {
        const response = await fetch(triggerUrl, {
            method: "POST",
            headers,
            signal: controller.signal
        });
        if (!response.ok && response.status !== 201) {
            throw new Error(`Jenkins trigger returned HTTP ${response.status}`);
        }

        const dep = {
            id: randomUUID(),
            projectId: DEFAULT_PROJECT.id,
            version: payload.version || `build-${nextBuild}`,
            commitId: payload.commitId || null,
            branch: payload.branch || config.githubBranch,
            environment: payload.environment || "staging",
            status: "pending",
            buildNumber: nextBuild,
            triggeredBy: actor,
            notes: payload.notes || "Triggered via Jenkins REST API.",
            startedAt: now,
            finishedAt: null,
            durationSeconds: null,
            isDemo: false,
            logs: [
                { timestamp: now, level: "INFO", message: `Jenkins job "${config.jenkinsJob}" triggered (HTTP ${response.status}). Monitor build progress in CI/CD Pipeline.` }
            ]
        };
        store.addDeployment(dep);

        logActivity({
            actor,
            category: "deployment",
            action: "Triggered Jenkins deployment",
            target: `${config.jenkinsJob} (${dep.environment})`,
            severity: "info",
            details: { deploymentId: dep.id, executed: true }
        });

        createNotification({
            category: "deployment",
            severity: "info",
            title: "Deployment triggered in Jenkins",
            message: `Job "${config.jenkinsJob}" was queued for ${dep.environment}.`,
            source: "jenkins"
        });

        return { executed: true, deployment: dep };
    } catch (err) {
        throw new AppError(502, `Failed to trigger Jenkins build: ${err.message}`, "JENKINS_TRIGGER_FAILED");
    } finally {
        clearTimeout(timer);
    }
}

module.exports = {
    DEPLOYMENT_STATES,
    listDeployments,
    getDeploymentById,
    getDeploymentStats,
    triggerDeployment
};
