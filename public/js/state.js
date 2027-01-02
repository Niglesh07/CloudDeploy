// Non-sensitive UI preferences only (theme, refresh interval, notification prefs)
const PREFS_KEY = "clouddeploy_ui_prefs_v1";

const defaults = {
    theme: "dark",
    refreshIntervalSec: 30,
    healthAutoRefresh: true,
    notifyDeployments: true,
    notifyHealth: true,
    notifySecurity: true
};

function loadPrefs() {
    try {
        const raw = localStorage.getItem(PREFS_KEY);
        if (!raw) return { ...defaults };
        const parsed = JSON.parse(raw);
        return {
            theme: parsed.theme === "light" ? "light" : "dark",
            refreshIntervalSec: [10, 15, 30, 60, 120].includes(parsed.refreshIntervalSec) ? parsed.refreshIntervalSec : 30,
            healthAutoRefresh: parsed.healthAutoRefresh !== false,
            notifyDeployments: parsed.notifyDeployments !== false,
            notifyHealth: parsed.notifyHealth !== false,
            notifySecurity: parsed.notifySecurity !== false
        };
    } catch {
        return { ...defaults };
    }
}

export const state = {
    route: "dashboard",
    globalSearch: "",
    unreadNotifications: 0,
    prefs: loadPrefs()
};

export function savePrefs(patch) {
    state.prefs = { ...state.prefs, ...patch };
    try {
        localStorage.setItem(PREFS_KEY, JSON.stringify(state.prefs));
    } catch { /* ignore storage quota errors */ }
    applyTheme(state.prefs.theme);
}

export function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme === "light" ? "light" : "dark");
}
