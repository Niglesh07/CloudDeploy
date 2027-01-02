import { api } from "./api.js";
import { state, savePrefs, applyTheme } from "./state.js";
import { iconSvg } from "./icons.js";
import { el, clear, toast } from "./ui.js";

import { renderDashboard } from "./views/dashboard.js";
import { renderDeployments } from "./views/deployments.js";
import { renderPipeline } from "./views/pipeline.js";
import { renderDocker } from "./views/docker.js";
import { renderAws } from "./views/aws.js";
import { renderLogs } from "./views/logs.js";
import { renderHealth } from "./views/health.js";
import { renderTasks } from "./views/tasks.js";
import { renderActivity } from "./views/activity.js";
import { renderSettings } from "./views/settings.js";

const NAV_GROUPS = [
    {
        label: "Overview",
        items: [
            { id: "dashboard", label: "Dashboard", icon: "dashboard", render: renderDashboard },
            { id: "health", label: "Health Monitor", icon: "health", render: renderHealth }
        ]
    },
    {
        label: "Delivery & CI/CD",
        items: [
            { id: "deployments", label: "Deployments", icon: "deployments", render: renderDeployments },
            { id: "pipeline", label: "CI/CD Pipeline", icon: "pipeline", render: renderPipeline },
            { id: "tasks", label: "Tasks", icon: "tasks", render: renderTasks }
        ]
    },
    {
        label: "Infrastructure",
        items: [
            { id: "docker", label: "Docker", icon: "docker", render: renderDocker },
            { id: "aws", label: "AWS EC2 / CW", icon: "aws", render: renderAws },
            { id: "logs", label: "Logs & Debug", icon: "logs", render: renderLogs }
        ]
    },
    {
        label: "Workspace",
        items: [
            { id: "activity", label: "Activity & Alerts", icon: "activity", render: renderActivity, badge: true },
            { id: "settings", label: "Settings", icon: "settings", render: renderSettings }
        ]
    }
];

const ROUTE_MAP = {};
for (const group of NAV_GROUPS) {
    for (const item of group.items) {
        ROUTE_MAP[item.id] = item;
    }
}

let activeCleanup = null;

function closeMobileSidebar() {
    document.getElementById("sidebar")?.classList.remove("open");
    document.getElementById("sidebarBackdrop")?.classList.remove("open");
}

function updateThemeIcon() {
    const btn = document.getElementById("themeToggleBtn");
    if (!btn) return;
    clear(btn);
    btn.appendChild(iconSvg(state.prefs.theme === "dark" ? "sun" : "moon", 17));
}

function updateHeaderStatus(status, unreadCount) {
    if (status) {
        const dot = document.getElementById("sidebarHealthDot");
        const txt = document.getElementById("sidebarHealthText");
        if (dot) dot.className = `status-dot ${status === "UP" ? "up" : "down"}`;
        if (txt) txt.textContent = status === "UP" ? "API Healthy" : "API Offline";
    }
    if (typeof unreadCount === "number") {
        state.unreadNotifications = unreadCount;
        const notifDot = document.getElementById("notifDot");
        if (notifDot) notifDot.hidden = unreadCount === 0;
        const navBadge = document.getElementById("activityNavBadge");
        if (navBadge) {
            navBadge.textContent = String(unreadCount);
            navBadge.hidden = unreadCount === 0;
        }
    }
}

function renderSidebarNav() {
    const nav = document.getElementById("sidebarNav");
    if (!nav) return;
    clear(nav);

    NAV_GROUPS.forEach(group => {
        const section = el("div", {},
            el("div", { class: "nav-section-label", text: group.label }),
            el("div", { class: "nav-list" },
                group.items.map(item => el("button", {
                    type: "button",
                    class: `nav-item ${state.route === item.id ? "active" : ""}`,
                    dataset: { route: item.id },
                    on: {
                        click: () => {
                            closeMobileSidebar();
                            navigate(item.id);
                        }
                    }
                },
                    iconSvg(item.icon, 18),
                    el("span", { text: item.label }),
                    item.badge
                        ? el("span", {
                            id: "activityNavBadge",
                            class: "nav-badge",
                            hidden: state.unreadNotifications === 0,
                            text: String(state.unreadNotifications)
                        })
                        : null
                ))
            )
        );
        nav.appendChild(section);
    });
}

function highlightActiveNav() {
    document.querySelectorAll(".nav-item").forEach(btn => {
        btn.classList.toggle("active", btn.dataset.route === state.route);
    });
}

async function navigate(routeId, updateHash = true) {
    const route = ROUTE_MAP[routeId] ? routeId : "dashboard";
    if (typeof activeCleanup === "function") {
        activeCleanup();
        activeCleanup = null;
    }

    state.route = route;
    if (updateHash && window.location.hash !== `#${route}`) {
        window.location.hash = `#${route}`;
    }
    highlightActiveNav();

    const container = document.getElementById("pageContent");
    if (!container) return;

    const ctx = {
        get globalSearch() { return state.globalSearch; },
        navigate,
        updateHeaderStatus,
        updateThemeIcon,
        registerCleanup(fn) { activeCleanup = fn; }
    };

    await ROUTE_MAP[route].render(container, ctx);
}

async function bootstrapHealth() {
    try {
        const [health, notifs] = await Promise.all([
            api.getHealth(),
            api.getNotifications().catch(() => null)
        ]);
        updateHeaderStatus(health.status, notifs?.data?.unreadCount);
        const ver = document.getElementById("sidebarVersion");
        if (ver && health.version) ver.textContent = `v${health.version}`;
    } catch {
        updateHeaderStatus("DOWN", null);
    }
}

function init() {
    applyTheme(state.prefs.theme);
    updateThemeIcon();
    renderSidebarNav();

    // Topbar bindings
    document.getElementById("themeToggleBtn")?.addEventListener("click", () => {
        const next = state.prefs.theme === "dark" ? "light" : "dark";
        savePrefs({ theme: next });
        updateThemeIcon();
    });

    document.getElementById("refreshBtn")?.addEventListener("click", () => {
        navigate(state.route, false);
        toast("View refreshed.", "info", 1600);
    });

    document.getElementById("notificationsBtn")?.addEventListener("click", () => navigate("activity"));
    document.getElementById("settingsQuickBtn")?.addEventListener("click", () => navigate("settings"));
    document.getElementById("profileBtn")?.addEventListener("click", () => navigate("settings"));

    document.getElementById("mobileMenuBtn")?.addEventListener("click", () => {
        document.getElementById("sidebar")?.classList.toggle("open");
        document.getElementById("sidebarBackdrop")?.classList.toggle("open");
    });
    document.getElementById("sidebarBackdrop")?.addEventListener("click", closeMobileSidebar);

    const searchInput = document.getElementById("globalSearchInput");
    searchInput?.addEventListener("keydown", (e) => {
        if (e.key !== "Enter") return;
        const q = searchInput.value.trim();
        state.globalSearch = q;
        const lower = q.toLowerCase();
        const pageMatch = Object.values(ROUTE_MAP).find(r => r.label.toLowerCase() === lower || r.id === lower);
        if (pageMatch) {
            state.globalSearch = "";
            searchInput.value = "";
            navigate(pageMatch.id);
        } else if (["deployments", "tasks", "logs"].includes(state.route)) {
            navigate(state.route, false);
        } else {
            navigate("tasks");
        }
    });

    window.addEventListener("hashchange", () => {
        const hashRoute = window.location.hash.replace(/^#/, "");
        if (ROUTE_MAP[hashRoute] && hashRoute !== state.route) {
            navigate(hashRoute, false);
        }
    });

    const initialRoute = window.location.hash.replace(/^#/, "");
    navigate(ROUTE_MAP[initialRoute] ? initialRoute : "dashboard", false);
    bootstrapHealth();
}

init();
