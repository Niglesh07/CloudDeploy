"use strict";

const { getAppLogs } = require("../middleware/logger");
const { store } = require("../models/store");
const docker = require("../integrations/docker");
const jenkins = require("../integrations/jenkins");
const nginx = require("../integrations/nginx");

function inferLevel(line) {
    const upper = String(line || "").toUpperCase();
    if (upper.includes("ERROR") || upper.includes("FATAL") || upper.includes("EXCEPTION") || upper.includes(" 502 ") || upper.includes(" 500 ")) {
        return "ERROR";
    }
    if (upper.includes("WARN") || upper.includes("TIMEOUT") || upper.includes("DENIED") || upper.includes("UNAUTHORIZED")) {
        return "WARNING";
    }
    if (upper.includes("DEBUG")) {
        return "DEBUG";
    }
    return "INFO";
}

function buildInvestigationSummary(entries) {
    const errors = entries.filter(e => e.level === "ERROR");
    const warnings = entries.filter(e => e.level === "WARNING");

    if (errors.length === 0 && warnings.length === 0) {
        return {
            hasIssues: false,
            detectedFacts: [
                `Analyzed ${entries.length} log entries across selected sources.`,
                "No ERROR or WARNING entries were detected in the current filter window."
            ],
            affectedComponents: [],
            suggestedRootCauses: [],
            recommendedSteps: [
                "Keep monitoring /health, CloudWatch metrics, and Nginx error logs after each deployment.",
                "Configure live Docker, Jenkins, and Nginx log sources to inspect production host logs here."
            ]
        };
    }

    const componentCounts = {};
    for (const e of [...errors, ...warnings]) {
        const comp = e.component || e.source || "unknown";
        componentCounts[comp] = (componentCounts[comp] || 0) + 1;
    }
    const affectedComponents = Object.entries(componentCounts)
        .sort((a, b) => b[1] - a[1])
        .map(([name, count]) => ({ name, count }));

    const combinedText = [...errors, ...warnings].map(e => e.message).join(" ").toLowerCase();
    const suggestedRootCauses = [];
    const recommendedSteps = [];

    if (combinedText.includes("502") || combinedText.includes("bad gateway")) {
        suggestedRootCauses.push("Nginx upstream connection may be failing (app stopped, wrong port, or wrong host binding).");
        recommendedSteps.push("On EC2: run `sudo nginx -t`, inspect `/var/log/nginx/error.log`, and test `curl -i http://127.0.0.1:3000/health`.");
    }
    if (combinedText.includes("permission") || combinedText.includes("ssh") || combinedText.includes("scp")) {
        suggestedRootCauses.push("SSH private key ACL/permissions or credential mismatch during Jenkins deployment.");
        recommendedSteps.push("Verify Jenkins `ec2-ssh-key` credential, Windows `icacls` permissions, and EC2 security group SSH source IP.");
    }
    if (combinedText.includes("docker") || combinedText.includes("container")) {
        suggestedRootCauses.push("Docker daemon may be stopped, unreachable, or missing socket permissions.");
        recommendedSteps.push("Check `docker ps -a`, `docker info`, and `docker logs --tail 100 clouddeploy-app`.");
    }
    if (combinedText.includes("unauthorized") || combinedText.includes("admin_api_key")) {
        suggestedRootCauses.push("A protected endpoint was called without valid server-configured `ADMIN_API_KEY`.");
        recommendedSteps.push("Verify `ADMIN_API_KEY` is configured on the server and sent via `X-Admin-Key` header for authorized admin actions.");
    }
    if (combinedText.includes("not found") || combinedText.includes("404")) {
        suggestedRootCauses.push("Client requested a non-existent resource or API route.");
        recommendedSteps.push("Verify request URL/ID matches `/api/tasks` or `/api/deployments` documentation.");
    }
    if (suggestedRootCauses.length === 0) {
        suggestedRootCauses.push("One or more application or integration warnings/errors require manual log review (root cause is not automatically confirmed).");
        recommendedSteps.push("Start with the earliest chronological ERROR entry before restarting services.");
        recommendedSteps.push("Correlate the timestamp with recent Jenkins builds, container restarts, or CloudWatch spikes.");
    }

    return {
        hasIssues: true,
        detectedFacts: [
            `Detected ${errors.length} ERROR and ${warnings.length} WARNING entries in the current view.`,
            `Most affected component: ${affectedComponents[0]?.name || "unknown"} (${affectedComponents[0]?.count || 0} events).`
        ],
        affectedComponents,
        suggestedRootCauses,
        recommendedSteps
    };
}

async function queryLogs({ source = "all", level = "all", search = "", date = "", limit = 200 } = {}) {
    const entries = [];
    const storedDeployments = store.getDeployments();
    const hasDemoDeployments = storedDeployments.some(d => d.isDemo);
    const deploymentsAvailability = hasDemoDeployments
        ? { mode: "demo", message: "Deployment logs (includes demo records where labelled)" }
        : storedDeployments.length > 0
            ? { mode: "live", message: "Real deployment logs" }
            : { mode: "not_configured", message: "No deployment logs recorded yet" };

    const sourceAvailability = {
        application: { mode: "live", message: "Real in-process Express request & server logs" },
        deployments: deploymentsAvailability,
        docker: { mode: "not_configured", message: "Docker socket unavailable" },
        jenkins: { mode: "not_configured", message: "Jenkins not configured" },
        nginx_access: { mode: "not_configured", message: "Nginx access log not found locally" },
        nginx_error: { mode: "not_configured", message: "Nginx error log not found locally" }
    };

    if (source === "all" || source === "application") {
        entries.push(...getAppLogs());
    }

    if (source === "all" || source === "deployments") {
        for (const dep of store.getDeployments()) {
            for (const line of dep.logs || []) {
                entries.push({
                    id: `${dep.id}-${line.timestamp}`,
                    timestamp: line.timestamp,
                    source: "deployments",
                    component: `deploy:${dep.version}`,
                    level: line.level || "INFO",
                    message: line.message,
                    isDemo: Boolean(dep.isDemo)
                });
            }
        }
    }

    if (source === "all" || source === "nginx_access" || source === "nginx_error") {
        const type = source === "nginx_access" ? "access" : source === "nginx_error" ? "error" : "both";
        const ngx = nginx.getNginxLogs(type, 80);
        if (ngx.mode === "live") {
            if (ngx.accessLines.length) sourceAvailability.nginx_access = { mode: "live", message: ngx.accessPath };
            if (ngx.errorLines.length) sourceAvailability.nginx_error = { mode: "live", message: ngx.errorPath };
            ngx.accessLines.forEach((msg, i) => {
                entries.push({
                    id: `nginx-access-${i}`,
                    timestamp: new Date().toISOString(),
                    source: "nginx_access",
                    component: "nginx",
                    level: inferLevel(msg),
                    message: msg
                });
            });
            ngx.errorLines.forEach((msg, i) => {
                entries.push({
                    id: `nginx-error-${i}`,
                    timestamp: new Date().toISOString(),
                    source: "nginx_error",
                    component: "nginx",
                    level: inferLevel(msg) === "INFO" ? "ERROR" : inferLevel(msg),
                    message: msg
                });
            });
        }
    }

    if (source === "jenkins") {
        const jLogs = await jenkins.getLastBuildConsoleLogs(150);
        sourceAvailability.jenkins = { mode: jLogs.mode, message: jLogs.message || "Jenkins console logs" };
        jLogs.lines.forEach((msg, i) => {
            entries.push({
                id: `jenkins-${i}`,
                timestamp: new Date().toISOString(),
                source: "jenkins",
                component: "jenkins",
                level: inferLevel(msg),
                message: msg
            });
        });
    } else if (jenkins.isConfigured() && source === "all") {
        const jLogs = await jenkins.getLastBuildConsoleLogs(40);
        sourceAvailability.jenkins = { mode: jLogs.mode, message: jLogs.message || "Jenkins console logs" };
        jLogs.lines.forEach((msg, i) => {
            entries.push({
                id: `jenkins-${i}`,
                timestamp: new Date().toISOString(),
                source: "jenkins",
                component: "jenkins",
                level: inferLevel(msg),
                message: msg
            });
        });
    }

    if (source === "docker" || source === "all") {
        const containers = await docker.listContainers();
        if (containers.mode === "live" && containers.containers.length > 0) {
            const target = containers.containers.find(c => c.status === "running") || containers.containers[0];
            sourceAvailability.docker = { mode: "live", message: `Reading logs from ${target.name}` };
            try {
                const tailCount = source === "all" ? 40 : 100;
                const cLogs = await docker.getContainerLogs(target.id, tailCount);
                cLogs.lines.forEach((msg, i) => {
                    entries.push({
                        id: `docker-${i}`,
                        timestamp: new Date().toISOString(),
                        source: "docker",
                        component: target.name,
                        level: inferLevel(msg),
                        message: msg
                    });
                });
            } catch (err) {
                sourceAvailability.docker = { mode: "error", message: err.message };
            }
        } else {
            sourceAvailability.docker = { mode: containers.mode, message: containers.message };
        }
    }

    // Apply filters
    let filtered = entries;
    if (level && level !== "all") {
        const target = String(level).toUpperCase();
        filtered = filtered.filter(e => e.level === target);
    }
    if (date) {
        filtered = filtered.filter(e => String(e.timestamp || "").startsWith(date));
    }
    if (search) {
        const q = String(search).toLowerCase();
        filtered = filtered.filter(e =>
            String(e.message || "").toLowerCase().includes(q) ||
            String(e.component || "").toLowerCase().includes(q) ||
            String(e.source || "").toLowerCase().includes(q)
        );
    }

    filtered.sort((a, b) => String(b.timestamp || "").localeCompare(String(a.timestamp || "")));
    const safeLimit = Math.min(Math.max(Number.parseInt(limit, 10) || 200, 10), 500);
    const items = filtered.slice(0, safeLimit);

    return {
        items,
        totalMatched: filtered.length,
        sourceAvailability,
        investigation: buildInvestigationSummary(items)
    };
}

module.exports = {
    queryLogs,
    buildInvestigationSummary
};
