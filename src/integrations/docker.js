"use strict";

const http = require("http");
const https = require("https");
const config = require("../config/env");
const { isSafeId, redactSecrets } = require("../utils/sanitize");
const { AppError } = require("../utils/response");

function getDemoContainers() {
    const now = Date.now();
    return [
        {
            id: "a1b2c3d4e5f6",
            fullId: "a1b2c3d4e5f6789012345678901234567890abcd",
            name: "clouddeploy-app",
            image: "clouddeploy:latest",
            status: "running",
            state: "Up (demo data — Docker socket unavailable)",
            created: new Date(now - 6 * 3_600_000).toISOString(),
            ports: [{ hostPort: 3000, containerPort: 3000, protocol: "tcp" }],
            cpuPercent: null,
            memoryUsageMb: null,
            memoryLimitMb: null,
            isDemo: true
        },
        {
            id: "f6e5d4c3b2a1",
            fullId: "f6e5d4c3b2a1098765432109876543210987fedc",
            name: "clouddeploy-jenkins",
            image: "clouddeploy:latest",
            status: "exited",
            state: "Exited (demo data — local CI test container)",
            created: new Date(now - 52 * 3_600_000).toISOString(),
            ports: [{ hostPort: 3001, containerPort: 3000, protocol: "tcp" }],
            cpuPercent: null,
            memoryUsageMb: null,
            memoryLimitMb: null,
            isDemo: true
        }
    ];
}

/**
 * Low-level Docker Engine API request via Unix socket / Windows named pipe or HTTP(S).
 * Uses Node's `http` module directly — zero shell execution, zero command injection risk.
 */
function dockerRequest(method, apiPath, timeoutMs = config.dockerTimeoutMs) {
    return new Promise((resolve, reject) => {
        const options = {
            method,
            path: apiPath,
            timeout: timeoutMs,
            headers: {
                Accept: "application/json"
            }
        };

        let transport = http;
        if (config.dockerHost) {
            const parsed = new URL(config.dockerHost.replace(/^tcp:\/\//, "http://"));
            transport = parsed.protocol === "https:" ? https : http;
            options.hostname = parsed.hostname;
            options.port = parsed.port || (parsed.protocol === "https:" ? 2376 : 2375);
        } else {
            options.socketPath = config.dockerSocket;
        }

        const req = transport.request(options, res => {
            const chunks = [];
            res.on("data", chunk => chunks.push(chunk));
            res.on("end", () => {
                const raw = Buffer.concat(chunks);
                const text = raw.toString("utf8");
                if (res.statusCode >= 400) {
                    const err = new Error(`Docker Engine returned HTTP ${res.statusCode}: ${text.slice(0, 200)}`);
                    err.statusCode = res.statusCode;
                    return reject(err);
                }
                return resolve({ statusCode: res.statusCode, text, buffer: raw, headers: res.headers });
            });
        });

        req.on("timeout", () => {
            req.destroy(new Error("Docker Engine request timed out"));
        });
        req.on("error", reject);
        req.end();
    });
}

function normalizeDockerContainer(raw) {
    const names = Array.isArray(raw.Names) ? raw.Names : [];
    const name = names.length ? names[0].replace(/^\//, "") : raw.Id.slice(0, 12);
    const ports = Array.isArray(raw.Ports)
        ? raw.Ports.map(p => ({
            hostPort: p.PublicPort || null,
            containerPort: p.PrivatePort || null,
            protocol: p.Type || "tcp",
            ip: p.IP || null
        }))
        : [];

    return {
        id: String(raw.Id || "").slice(0, 12),
        fullId: String(raw.Id || ""),
        name,
        image: raw.Image || "unknown",
        status: String(raw.State || "unknown").toLowerCase(),
        state: raw.Status || raw.State || "Unknown",
        created: raw.Created ? new Date(raw.Created * 1000).toISOString() : null,
        ports,
        cpuPercent: null,
        memoryUsageMb: null,
        memoryLimitMb: null,
        isDemo: false
    };
}

function stripDockerMultiplexHeader(buffer) {
    // Docker non-TTY log stream frames carry an 8-byte header per chunk.
    const lines = [];
    let offset = 0;
    while (offset + 8 <= buffer.length) {
        const streamType = buffer[offset];
        const size = buffer.readUInt32BE(offset + 4);
        if ((streamType === 1 || streamType === 2 || streamType === 0) && offset + 8 + size <= buffer.length) {
            lines.push(buffer.subarray(offset + 8, offset + 8 + size).toString("utf8"));
            offset += 8 + size;
        } else {
            // Raw TTY text stream
            return buffer.toString("utf8");
        }
    }
    return lines.length ? lines.join("") : buffer.toString("utf8");
}

async function listContainers() {
    try {
        const res = await dockerRequest("GET", "/containers/json?all=1");
        const parsed = JSON.parse(res.text);
        const containers = Array.isArray(parsed) ? parsed.map(normalizeDockerContainer) : [];
        return {
            mode: "live",
            connected: true,
            actionsEnabled: config.allowDockerActions && Boolean(config.adminApiKey),
            message: `Connected to Docker Engine (${containers.length} container(s))`,
            containers
        };
    } catch (err) {
        if (config.allowDemoMode) {
            return {
                mode: "demo",
                connected: false,
                actionsEnabled: false,
                message: `Docker Engine unreachable (${err.message}). Showing clearly labelled demo layout.`,
                containers: getDemoContainers()
            };
        }
        return {
            mode: "not_configured",
            connected: false,
            actionsEnabled: false,
            message: `Docker Engine unreachable: ${err.message}`,
            containers: []
        };
    }
}

async function getContainerStatus() {
    const result = await listContainers();
    return {
        mode: result.mode,
        connected: result.connected,
        actionsEnabled: result.actionsEnabled,
        containerCount: result.containers.length,
        runningCount: result.mode === "live"
            ? result.containers.filter(c => c.status === "running").length
            : null,
        message: result.message
    };
}

async function inspectContainer(containerId) {
    if (!isSafeId(containerId)) {
        throw new AppError(400, "Invalid container ID format", "INVALID_CONTAINER_ID");
    }

    try {
        const res = await dockerRequest("GET", `/containers/${encodeURIComponent(containerId)}/json`);
        const info = JSON.parse(res.text);
        return {
            mode: "live",
            container: {
                id: String(info.Id || "").slice(0, 12),
                name: String(info.Name || "").replace(/^\//, ""),
                image: info.Config?.Image || "unknown",
                created: info.Created,
                state: info.State,
                restartCount: info.RestartCount || 0,
                ports: info.NetworkSettings?.Ports || {},
                mounts: (info.Mounts || []).map(m => ({
                    type: m.Type,
                    source: m.Source,
                    destination: m.Destination,
                    rw: m.RW
                })),
                // Never return raw Env values because they can contain secrets
                envVarCount: Array.isArray(info.Config?.Env) ? info.Config.Env.length : 0,
                envVarKeys: Array.isArray(info.Config?.Env)
                    ? info.Config.Env.map(e => String(e).split("=")[0])
                    : []
            }
        };
    } catch (err) {
        throw new AppError(
            err.statusCode === 404 ? 404 : 503,
            err.statusCode === 404
                ? `Container "${containerId}" was not found in Docker Engine.`
                : `Docker Engine unavailable: ${err.message}. Live inspection cannot be completed.`,
            err.statusCode === 404 ? "CONTAINER_NOT_FOUND" : "DOCKER_UNAVAILABLE"
        );
    }
}

async function getContainerLogs(containerId, tail = 100) {
    if (!isSafeId(containerId)) {
        throw new AppError(400, "Invalid container ID format", "INVALID_CONTAINER_ID");
    }
    const safeTail = Math.min(Math.max(Number.parseInt(tail, 10) || 100, 10), 500);

    try {
        const res = await dockerRequest(
            "GET",
            `/containers/${encodeURIComponent(containerId)}/logs?stdout=1&stderr=1&timestamps=1&tail=${safeTail}`
        );
        const text = stripDockerMultiplexHeader(res.buffer);
        const lines = text
            .split(/\r?\n/)
            .filter(Boolean)
            .map(line => redactSecrets(line));
        return { mode: "live", containerId, lines };
    } catch (err) {
        throw new AppError(
            err.statusCode === 404 ? 404 : 503,
            err.statusCode === 404
                ? `Container "${containerId}" not found.`
                : `Docker Engine unavailable: ${err.message}. Cannot retrieve real container logs.`,
            err.statusCode === 404 ? "CONTAINER_NOT_FOUND" : "DOCKER_UNAVAILABLE"
        );
    }
}

async function performContainerAction(containerId, action) {
    const allowedActions = ["start", "stop", "restart"];
    if (!allowedActions.includes(action)) {
        throw new AppError(400, `Unsupported Docker action: ${action}`, "INVALID_ACTION");
    }
    if (!isSafeId(containerId)) {
        throw new AppError(400, "Invalid container ID format", "INVALID_CONTAINER_ID");
    }
    if (!config.allowDockerActions) {
        throw new AppError(
            403,
            "Docker mutations are disabled. Set ALLOW_DOCKER_ACTIONS=true and ADMIN_API_KEY on the server to enable.",
            "DOCKER_ACTIONS_DISABLED"
        );
    }

    try {
        await dockerRequest("POST", `/containers/${encodeURIComponent(containerId)}/${action}`, 10_000);
        return {
            executed: true,
            mode: "live",
            containerId,
            action,
            message: `Docker container "${containerId}" action "${action}" executed successfully.`
        };
    } catch (err) {
        throw new AppError(
            err.statusCode === 404 ? 404 : 503,
            err.statusCode === 404
                ? `Container "${containerId}" not found.`
                : `Failed to ${action} container "${containerId}": ${err.message}`,
            err.statusCode === 404 ? "CONTAINER_NOT_FOUND" : "DOCKER_ACTION_FAILED"
        );
    }
}

module.exports = {
    listContainers,
    getContainerStatus,
    inspectContainer,
    getContainerLogs,
    performContainerAction
};
