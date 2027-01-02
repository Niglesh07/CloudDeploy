import { iconSvg } from "./icons.js";

/**
 * Safe DOM element builder — always sets text via textContent to prevent XSS.
 */
export function el(tag, attrs = {}, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(attrs || {})) {
        if (value === undefined || value === null || value === false) continue;
        if (key === "class") {
            node.className = value;
        } else if (key === "text") {
            node.textContent = String(value);
        } else if (key === "on" && typeof value === "object") {
            for (const [event, handler] of Object.entries(value)) {
                if (handler) node.addEventListener(event, handler);
            }
        } else if (key === "dataset" && typeof value === "object") {
            for (const [dk, dv] of Object.entries(value)) {
                node.dataset[dk] = String(dv);
            }
        } else if (value === true) {
            node.setAttribute(key, "");
        } else {
            node.setAttribute(key, String(value));
        }
    }

    for (const child of children.flat()) {
        if (child === null || child === undefined || child === false) continue;
        if (typeof child === "string" || typeof child === "number") {
            node.appendChild(document.createTextNode(String(child)));
        } else {
            node.appendChild(child);
        }
    }
    return node;
}

export function clear(node) {
    while (node.firstChild) node.removeChild(node.firstChild);
    return node;
}

export function badge(label, variant = "neutral") {
    return el("span", { class: `badge badge-${variant}`, text: label });
}

export function statusVariant(status) {
    const s = String(status || "").toLowerCase();
    if (["up", "running", "successful", "success", "live", "ok", "configured", "completed"].includes(s)) return "success";
    if (["warning", "warn", "building", "testing", "deploying", "pending", "demo", "dev_mode", "degraded", "hybrid"].includes(s)) return "warning";
    if (["error", "failed", "failure", "down", "alarm", "critical", "stopped", "exited"].includes(s)) return "error";
    if (["info", "not_configured", "not_connected", "not_detected"].includes(s)) return "info";
    return "neutral";
}

export function banner({ variant = "info", title, text, action }) {
    return el(
        "div",
        { class: `banner banner-${variant}` },
        iconSvg(variant === "warning" || variant === "error" ? "alert" : "shield", 18),
        el("div", { class: "banner-body" },
            title ? el("div", { class: "banner-title", text: title }) : null,
            text ? el("div", { class: "banner-text", text }) : null
        ),
        action || null
    );
}

export function loadingState(message = "Loading data…") {
    return el("div", { class: "state-box" },
        el("div", { class: "spinner" }),
        el("div", { class: "state-desc", text: message })
    );
}

export function emptyState({ icon = "dashboard", title, description, action }) {
    return el("div", { class: "state-box" },
        iconSvg(icon, 34),
        el("div", { class: "state-title", text: title }),
        description ? el("div", { class: "state-desc", text: description }) : null,
        action || null
    );
}

export function errorState(message, onRetry) {
    return el("div", { class: "state-box" },
        iconSvg("alert", 34),
        el("div", { class: "state-title", text: "Unable to load data" }),
        el("div", { class: "state-desc", text: message }),
        onRetry ? el("button", { class: "btn btn-secondary btn-sm", type: "button", on: { click: onRetry } }, iconSvg("refresh", 14), "Retry") : null
    );
}

export function toast(message, variant = "info", durationMs = 3800) {
    const container = document.getElementById("toastContainer");
    if (!container) return;

    const node = el("div", { class: `toast ${variant}` },
        iconSvg(variant === "success" ? "check" : variant === "error" || variant === "warning" ? "alert" : "shield", 16),
        el("span", { style: "flex:1", text: message }),
        el("button", {
            class: "btn btn-ghost btn-sm",
            type: "button",
            style: "height:22px;padding:0 4px;",
            "aria-label": "Dismiss notification",
            on: { click: () => node.remove() }
        }, iconSvg("x", 13))
    );
    container.appendChild(node);
    setTimeout(() => node.remove(), durationMs);
}

export function closeModal() {
    const root = document.getElementById("modalRoot");
    if (root) clear(root);
}

export function openModal({ title, body, footer, large = false }) {
    const root = document.getElementById("modalRoot");
    if (!root) return;
    clear(root);

    const backdrop = el("div", {
        class: "modal-backdrop",
        on: {
            click: (e) => { if (e.target === backdrop) closeModal(); }
        }
    });

    const dialog = el("div", { class: `modal-dialog ${large ? "modal-lg" : ""}`, role: "dialog", "aria-modal": "true" },
        el("div", { class: "modal-header" },
            el("h3", { class: "modal-title", text: title }),
            el("button", {
                class: "btn btn-ghost btn-sm",
                type: "button",
                "aria-label": "Close dialog",
                on: { click: closeModal }
            }, iconSvg("x", 16))
        ),
        el("div", { class: "modal-body" }, body),
        footer ? el("div", { class: "modal-footer" }, footer) : null
    );

    backdrop.appendChild(dialog);
    root.appendChild(backdrop);
}

export function confirmDialog({ title = "Confirm action", message, confirmLabel = "Confirm", danger = false, onConfirm }) {
    openModal({
        title,
        body: el("p", { style: "margin:0;color:var(--text-secondary)", text: message }),
        footer: [
            el("button", { class: "btn btn-secondary", type: "button", on: { click: closeModal }, text: "Cancel" }),
            el("button", {
                class: `btn ${danger ? "btn-danger" : "btn-primary"}`,
                type: "button",
                on: {
                    click: async () => {
                        closeModal();
                        await onConfirm();
                    }
                },
                text: confirmLabel
            })
        ]
    });
}

export function formatRelativeTime(iso) {
    if (!iso) return "—";
    const ts = new Date(iso).getTime();
    if (Number.isNaN(ts)) return "—";
    const diffSec = Math.floor((Date.now() - ts) / 1000);
    if (diffSec < 10) return "Just now";
    if (diffSec < 60) return `${diffSec}s ago`;
    if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
    if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
    return `${Math.floor(diffSec / 86400)}d ago`;
}

export function formatUptime(seconds) {
    const s = Math.max(0, Number(seconds) || 0);
    const d = Math.floor(s / 86400);
    const h = Math.floor((s % 86400) / 3600);
    const m = Math.floor((s % 3600) / 60);
    const rem = s % 60;
    if (d > 0) return `${d}d ${h}h ${m}m`;
    if (h > 0) return `${h}h ${m}m`;
    if (m > 0) return `${m}m ${rem}s`;
    return `${rem}s`;
}

export function formatDateTime(iso) {
    if (!iso) return "—";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "—";
    return d.toLocaleString(undefined, {
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit"
    });
}

export function pageHeader({ title, subtitle, actions = [] }) {
    return el("div", { class: "page-header" },
        el("div", {},
            el("h1", { class: "page-title", text: title }),
            subtitle ? el("p", { class: "page-subtitle", text: subtitle }) : null
        ),
        actions.length ? el("div", { class: "page-actions" }, actions) : null
    );
}
