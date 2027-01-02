"use strict";

process.env.NODE_ENV = "test";
process.env.STORAGE_MODE = "memory";
process.env.DATABASE_URL = "";
process.env.ADMIN_API_KEY = "";
process.env.JENKINS_URL = "";
process.env.AWS_REGION = "";
process.env.ALLOW_DEMO_MODE = "true";

const { describe, it, before, after, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");

const { createApp } = require("../src/app");
const { store } = require("../src/models/store");
const { clearAppLogs } = require("../src/middleware/logger");
const { redactSecrets } = require("../src/utils/sanitize");

let server;
let baseUrl;

async function req(path, options = {}) {
    const res = await fetch(`${baseUrl}${path}`, {
        ...options,
        headers: {
            ...(options.body !== undefined ? { "Content-Type": "application/json" } : {}),
            ...(options.headers || {})
        },
        body: options.body !== undefined
            ? (typeof options.body === "string" ? options.body : JSON.stringify(options.body))
            : undefined
    });
    const ct = res.headers.get("content-type") || "";
    const data = ct.includes("application/json") ? await res.json() : await res.text();
    return { status: res.status, headers: res.headers, data };
}

before(async () => {
    const app = createApp();
    server = http.createServer(app);
    await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
    const addr = server.address();
    baseUrl = `http://127.0.0.1:${addr.port}`;
});

after(async () => {
    if (server) {
        await new Promise(resolve => server.close(resolve));
    }
});

beforeEach(() => {
    store.reset({ includeDemoDeployments: true });
    clearAppLogs();
});

describe("Health Endpoints", () => {
    it("GET /health preserves legacy UP contract and returns security headers", async () => {
        const res = await req("/health");
        assert.equal(res.status, 200);
        assert.equal(res.data.status, "UP");
        assert.equal(res.data.message, "CloudDeploy application is running");
        assert.equal(typeof res.data.uptimeSeconds, "number");
        assert.equal(res.headers.get("x-content-type-options"), "nosniff");
        assert.equal(res.headers.get("x-frame-options"), "DENY");
        assert.ok(res.headers.get("content-security-policy"));
    });

    it("GET /api/health/details returns component readiness telemetry", async () => {
        const res = await req("/api/health/details");
        assert.equal(res.status, 200);
        assert.equal(res.data.ok, true);
        assert.equal(res.data.data.status, "UP");
        assert.ok(res.data.data.components.application);
        assert.ok(res.data.data.components.database);
        assert.ok(res.data.data.components.docker);
        assert.ok(res.data.data.components.aws);
        assert.ok(res.data.data.memory.systemUsedPercent >= 0);
    });
});

describe("Legacy-Compatible Task API", () => {
    it("GET /api/tasks returns an empty array initially", async () => {
        const res = await req("/api/tasks");
        assert.equal(res.status, 200);
        assert.deepEqual(res.data, []);
    });

    it("POST, PUT, DELETE /api/tasks full lifecycle works with legacy fields", async () => {
        const created = await req("/api/tasks", {
            method: "POST",
            body: { title: "Verify Docker build" }
        });
        assert.equal(created.status, 201);
        assert.ok(created.data.id);
        assert.equal(created.data.title, "Verify Docker build");
        assert.equal(created.data.completed, false);
        assert.equal(created.data.priority, "medium");

        const updated = await req(`/api/tasks/${created.data.id}`, {
            method: "PUT",
            body: { completed: true }
        });
        assert.equal(updated.status, 200);
        assert.equal(updated.data.completed, true);

        const edited = await req(`/api/tasks/${created.data.id}`, {
            method: "PUT",
            body: { title: "Verify hardened Dockerfile", priority: "high", category: "security" }
        });
        assert.equal(edited.status, 200);
        assert.equal(edited.data.title, "Verify hardened Dockerfile");
        assert.equal(edited.data.priority, "high");
        assert.equal(edited.data.category, "security");

        const stats = await req("/api/tasks/stats");
        assert.equal(stats.status, 200);
        assert.equal(stats.data.data.total, 1);
        assert.equal(stats.data.data.completed, 1);
        assert.equal(stats.data.data.completionRate, 100);

        const del = await req(`/api/tasks/${created.data.id}`, { method: "DELETE" });
        assert.equal(del.status, 200);
        assert.equal(del.data.message, "Task deleted successfully");

        const afterDel = await req("/api/tasks");
        assert.equal(afterDel.data.length, 0);
    });

    it("Validates task input and handles malformed bodies cleanly", async () => {
        const emptyTitle = await req("/api/tasks", { method: "POST", body: { title: "   " } });
        assert.equal(emptyTitle.status, 400);

        const badPriority = await req("/api/tasks", {
            method: "POST",
            body: { title: "Test", priority: "urgent-invalid" }
        });
        assert.equal(badPriority.status, 400);

        const missingBody = await req("/api/tasks", { method: "POST" });
        assert.equal(missingBody.status, 400);

        const badJson = await req("/api/tasks", { method: "POST", body: "{not-json" });
        assert.equal(badJson.status, 400);

        const created = await req("/api/tasks", { method: "POST", body: { title: "Check PUT" } });
        const badPut = await req(`/api/tasks/${created.data.id}`, { method: "PUT", body: { completed: "yes" } });
        assert.equal(badPut.status, 400);
        assert.equal(badPut.data.message, "Completed must be true or false");

        const notFound = await req("/api/tasks/non-existent-id", { method: "PUT", body: { completed: true } });
        assert.equal(notFound.status, 404);
    });

    it("Supports search, status, priority, category filtering and sorting", async () => {
        await req("/api/tasks", { method: "POST", body: { title: "Alpha task", priority: "low", category: "general" } });
        const b = await req("/api/tasks", { method: "POST", body: { title: "Beta security", priority: "critical", category: "security" } });
        await req(`/api/tasks/${b.data.id}`, { method: "PUT", body: { completed: true } });

        const filtered = await req("/api/tasks?category=security&status=completed");
        assert.equal(filtered.status, 200);
        assert.equal(filtered.data.length, 1);
        assert.equal(filtered.data[0].title, "Beta security");

        const sorted = await req("/api/tasks?sort=priority");
        assert.equal(sorted.data[0].priority, "critical");
    });
});

describe("Platform Monitoring & Integration Honesty", () => {
    it("GET /api/overview returns dashboard stats and labels unconfigured integrations honestly", async () => {
        const res = await req("/api/overview");
        assert.equal(res.status, 200);
        assert.equal(res.data.ok, true);
        assert.equal(res.data.data.server.status, "UP");
        assert.equal(res.data.data.pipeline.stages.length, 10);
        assert.equal(res.data.data.infrastructure.aws.mode, "not_configured");
    });

    it("GET /api/pipeline returns 10 stages with demo/not_configured honesty", async () => {
        const res = await req("/api/pipeline");
        assert.equal(res.status, 200);
        assert.equal(res.data.data.stages.length, 10);
        assert.equal(res.data.data.mode, "demo");
    });

    it("GET /api/aws/overview never fabricates live metrics when unconfigured", async () => {
        const res = await req("/api/aws/overview?range=1h");
        assert.equal(res.status, 200);
        assert.equal(res.data.data.connected, false);
        assert.equal(res.data.data.mode, "not_configured");
        assert.deepEqual(res.data.data.metrics.cpuUtilization, []);
    });

    it("GET /api/logs includes investigation summary separating facts and suggestions", async () => {
        const res = await req("/api/logs?source=deployments");
        assert.equal(res.status, 200);
        assert.ok(Array.isArray(res.data.data.investigation.detectedFacts));
        assert.ok(Array.isArray(res.data.data.investigation.recommendedSteps));
    });

    it("GET /api/settings never leaks secrets", async () => {
        const res = await req("/api/settings");
        assert.equal(res.status, 200);
        const text = JSON.stringify(res.data);
        assert.equal(text.includes("SECRET_ACCESS_KEY"), false);
        assert.equal(text.includes("apiToken"), false);
    });
});

describe("Security Guards & Error Handling", () => {
    it("Blocks Docker mutating actions when ADMIN_API_KEY is not configured (fail closed)", async () => {
        const res = await req("/api/docker/containers/abc123/restart", { method: "POST" });
        assert.equal(res.status, 403);
        assert.equal(res.data.ok, false);
    });

    it("Blocks deployment trigger when ADMIN_API_KEY is not configured", async () => {
        const res = await req("/api/deployments/trigger", {
            method: "POST",
            body: { version: "v2.0.0", environment: "production" }
        });
        assert.equal(res.status, 403);
    });

    it("Blocks log CSV download without ADMIN_API_KEY", async () => {
        const res = await req("/api/logs/download");
        assert.equal(res.status, 403);
    });

    it("Returns JSON 404 for unknown API routes", async () => {
        const res = await req("/api/does-not-exist");
        assert.equal(res.status, 404);
        assert.equal(res.data.ok, false);
    });

    it("Redacts secrets from log strings", () => {
        const sample = "Using key AKIAIOSFODNN7EXAMPLE and token ghp_1234567890abcdefghij123456 and Bearer secret.jwt.token";
        const redacted = redactSecrets(sample);
        assert.equal(redacted.includes("AKIAIOSFODNN7EXAMPLE"), false);
        assert.equal(redacted.includes("ghp_1234567890abcdefghij123456"), false);
        assert.equal(redacted.includes("secret.jwt.token"), false);
    });
});
