// CloudDeploy Frontend API Client
// Never stores sensitive server credentials in localStorage.
// Optional admin key is held strictly in memory for the current tab session only.

let sessionAdminKey = "";

export function setSessionAdminKey(key) {
    sessionAdminKey = typeof key === "string" ? key.trim() : "";
}

export function hasSessionAdminKey() {
    return Boolean(sessionAdminKey);
}

async function request(url, options = {}) {
    const headers = {
        Accept: "application/json",
        ...(options.body !== undefined ? { "Content-Type": "application/json" } : {}),
        ...(sessionAdminKey ? { "X-Admin-Key": sessionAdminKey } : {}),
        ...(options.headers || {})
    };

    const response = await fetch(url, {
        ...options,
        headers,
        body: options.body !== undefined ? JSON.stringify(options.body) : undefined
    });

    const contentType = response.headers.get("content-type") || "";
    const payload = contentType.includes("application/json")
        ? await response.json()
        : await response.text();

    if (!response.ok) {
        const message = (payload && (payload.message || payload.error?.message)) || `Request failed (${response.status})`;
        const err = new Error(message);
        err.status = response.status;
        err.code = payload?.error?.code || "HTTP_ERROR";
        err.details = payload?.error?.details;
        throw err;
    }

    return payload;
}

export const api = {
    // Health
    getHealth: () => request("/health"),
    getHealthDetails: () => request("/api/health/details"),

    // Overview & Settings
    getOverview: () => request("/api/overview"),
    getSettings: () => request("/api/settings"),

    // Tasks (preserves original API contracts)
    getTasks: (params = {}) => {
        const qs = new URLSearchParams(
            Object.entries(params).filter(([, v]) => v !== undefined && v !== "" && v !== "all")
        ).toString();
        return request(`/api/tasks${qs ? `?${qs}` : ""}`);
    },
    getTaskStats: () => request("/api/tasks/stats"),
    createTask: (data) => request("/api/tasks", { method: "POST", body: data }),
    updateTask: (id, data) => request(`/api/tasks/${encodeURIComponent(id)}`, { method: "PUT", body: data }),
    deleteTask: (id) => request(`/api/tasks/${encodeURIComponent(id)}`, { method: "DELETE" }),

    // Deployments & Pipeline
    getDeployments: (params = {}) => {
        const qs = new URLSearchParams(
            Object.entries(params).filter(([, v]) => v !== undefined && v !== "" && v !== "all")
        ).toString();
        return request(`/api/deployments${qs ? `?${qs}` : ""}`);
    },
    getDeployment: (id) => request(`/api/deployments/${encodeURIComponent(id)}`),
    triggerDeployment: (data) => request("/api/deployments/trigger", { method: "POST", body: data }),
    getPipeline: () => request("/api/pipeline"),

    // Docker
    getContainers: () => request("/api/docker/containers"),
    inspectContainer: (id) => request(`/api/docker/containers/${encodeURIComponent(id)}/inspect`),
    getContainerLogs: (id, tail = 100) => request(`/api/docker/containers/${encodeURIComponent(id)}/logs?tail=${tail}`),
    containerAction: (id, action) => request(`/api/docker/containers/${encodeURIComponent(id)}/${encodeURIComponent(action)}`, { method: "POST" }),

    // AWS
    getAwsOverview: (range = "3h") => request(`/api/aws/overview?range=${encodeURIComponent(range)}`),

    // Logs
    getLogs: (params = {}) => {
        const qs = new URLSearchParams(
            Object.entries(params).filter(([, v]) => v !== undefined && v !== "")
        ).toString();
        return request(`/api/logs${qs ? `?${qs}` : ""}`);
    },
    async downloadLogsCsv(params = {}) {
        const qs = new URLSearchParams(
            Object.entries(params).filter(([, v]) => v !== undefined && v !== "")
        ).toString();
        const res = await fetch(`/api/logs/download${qs ? `?${qs}` : ""}`, {
            headers: sessionAdminKey ? { "X-Admin-Key": sessionAdminKey } : {}
        });
        if (!res.ok) {
            let msg = `Download failed (${res.status})`;
            try {
                const json = await res.json();
                msg = json.message || msg;
            } catch { /* ignore */ }
            throw new Error(msg);
        }
        return res.blob();
    },

    // Activity & Notifications
    getActivity: (params = {}) => {
        const qs = new URLSearchParams(
            Object.entries(params).filter(([, v]) => v !== undefined && v !== "" && v !== "all")
        ).toString();
        return request(`/api/activity${qs ? `?${qs}` : ""}`);
    },
    getNotifications: (params = {}) => {
        const qs = new URLSearchParams(
            Object.entries(params).filter(([, v]) => v !== undefined && v !== "" && v !== "all")
        ).toString();
        return request(`/api/notifications${qs ? `?${qs}` : ""}`);
    },
    markNotificationRead: (id) => request(`/api/notifications/${encodeURIComponent(id)}/read`, { method: "POST" }),
    markAllNotificationsRead: () => request("/api/notifications/read-all", { method: "POST" })
};
