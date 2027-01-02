import { api, hasSessionAdminKey, setSessionAdminKey } from "../api.js";
import { state, savePrefs } from "../state.js";
import {
    el, clear, badge, banner, statusVariant, loadingState, errorState,
    toast, pageHeader
} from "../ui.js";

export async function renderSettings(container, ctx) {
    clear(container);
    container.appendChild(loadingState("Loading configuration status…"));

    try {
        const res = await api.getSettings();
        const data = res.data;

        clear(container);
        container.appendChild(pageHeader({
            title: "Settings",
            subtitle: "Appearance, refresh preferences, session admin key, and server-side integration status"
        }));

        container.appendChild(banner({
            variant: "info",
            title: "Credential Security",
            text: "Sensitive credentials (AWS keys, GitHub tokens, Jenkins tokens, DATABASE_URL) are configured strictly via server-side environment variables (.env) and are never exposed to the browser or stored in localStorage."
        }));

        // Appearance & Refresh
        const themeSelect = el("select", { class: "select" },
            el("option", { value: "dark", selected: state.prefs.theme === "dark", text: "Dark (Default)" }),
            el("option", { value: "light", selected: state.prefs.theme === "light", text: "Light" })
        );
        themeSelect.addEventListener("change", () => {
            savePrefs({ theme: themeSelect.value });
            ctx.updateThemeIcon();
            toast(`Switched to ${themeSelect.value} theme.`, "success", 2000);
        });

        const refreshSelect = el("select", { class: "select" },
            [10, 15, 30, 60, 120].map(sec => el("option", { value: String(sec), selected: state.prefs.refreshIntervalSec === sec, text: `${sec} seconds` }))
        );
        refreshSelect.addEventListener("change", () => {
            savePrefs({ refreshIntervalSec: Number(refreshSelect.value) });
            toast("Refresh interval updated.", "success", 2000);
        });

        // In-memory session admin key input (never saved to localStorage)
        const adminKeyInput = el("input", {
            class: "input mono",
            type: "password",
            placeholder: hasSessionAdminKey() ? "Key active in memory (enter to replace)" : "Optional session ADMIN_API_KEY",
            autocomplete: "off"
        });

        const appearanceCard = el("div", { class: "card" },
            el("h2", { class: "card-title mb-12", text: "Appearance & Preferences" }),
            el("div", { class: "form-grid" },
                el("div", { class: "form-field" }, el("label", { class: "form-label", text: "Theme" }), themeSelect),
                el("div", { class: "form-field" }, el("label", { class: "form-label", text: "Health Auto-Refresh Interval" }), refreshSelect)
            ),
            el("div", { class: "form-field mt-12" },
                el("label", { class: "form-label", text: "Notification Preferences (UI)" }),
                el("div", { class: "flex-row" }, [
                    ["notifyDeployments", "Deployments"],
                    ["notifyHealth", "Health Changes"],
                    ["notifySecurity", "Security Alerts"]
                ].map(([key, label]) => {
                    const cb = el("input", { type: "checkbox", checked: state.prefs[key] });
                    cb.addEventListener("change", () => savePrefs({ [key]: cb.checked }));
                    return el("label", { class: "flex-row", style: "font-size:13px;color:var(--text-secondary);cursor:pointer;" }, cb, label);
                }))
            )
        );

        const sessionAuthCard = el("div", { class: "card" },
            el("div", { class: "flex-between mb-12" },
                el("h2", { class: "card-title", text: "Admin Session Key (Memory Only)" }),
                badge(data.general.adminAuthConfigured ? "Server Guard Ready" : "Not Set on Server", data.general.adminAuthConfigured ? "success" : "warning")
            ),
            el("p", { class: "text-muted", style: "margin:0 0 12px;font-size:12.5px;", text: "Required only for protected actions (Docker start/stop/restart, deployment trigger, CSV log download). Cleared automatically when you close or refresh this tab." }),
            el("div", { class: "flex-row" },
                el("div", { style: "flex:1;min-width:200px;" }, adminKeyInput),
                el("button", {
                    class: "btn btn-primary btn-sm",
                    type: "button",
                    on: {
                        click: () => {
                            setSessionAdminKey(adminKeyInput.value);
                            adminKeyInput.value = "";
                            toast(hasSessionAdminKey() ? "Admin key stored in tab memory." : "Admin key cleared.", "info");
                            renderSettings(container, ctx);
                        }
                    },
                    text: "Set Key"
                }),
                hasSessionAdminKey()
                    ? el("button", {
                        class: "btn btn-danger btn-sm",
                        type: "button",
                        on: {
                            click: () => {
                                setSessionAdminKey("");
                                toast("Session admin key cleared.", "info");
                                renderSettings(container, ctx);
                            }
                        },
                        text: "Clear"
                    })
                    : null
            )
        );

        container.appendChild(el("div", { class: "grid-2" }, appearanceCard, sessionAuthCard));

        // General Runtime Info
        const g = data.general;
        const runtimeCard = el("div", { class: "card mb-16" },
            el("h2", { class: "card-title mb-12", text: "General Server Status" }),
            el("div", { class: "grid-3", style: "margin-bottom:0;" }, [
                ["Application", `${g.appName} v${g.version}`],
                ["Environment", g.environment],
                ["Listening Port", String(g.port)],
                ["Storage Engine", `${g.storageEngine} (${g.storageMode})`],
                ["Demo Fallback", g.demoModeEnabled ? "Enabled" : "Disabled"],
                ["Docker Mutations", g.dockerActionsEnabled ? "Enabled (Admin-gated)" : "Disabled (Safe Default)"]
            ].map(([k, v]) => el("div", { style: "padding:10px 12px;border:1px solid var(--border-subtle);border-radius:var(--radius-sm);background:var(--bg-elevated);" },
                el("div", { class: "text-muted", style: "font-size:11.5px;", text: k }),
                el("div", { class: "cell-strong mono", style: "font-size:13px;margin-top:2px;", text: v })
            )))
        );
        container.appendChild(runtimeCard);

        // Integration Configuration Status (Read-only)
        const ints = data.integrations;
        container.appendChild(el("div", { class: "grid-3" },
            el("div", { class: "card" },
                el("div", { class: "flex-between mb-12" },
                    el("h2", { class: "card-title", text: "GitHub" }),
                    badge(ints.github.configured ? "Configured" : "Not set", statusVariant(ints.github.configured ? "configured" : "not_configured"))
                ),
                el("div", { class: "list-stack" },
                    el("div", { class: "list-item" }, el("span", { class: "text-muted", text: "Repository" }), el("span", { class: "mono", text: ints.github.repo || "—" })),
                    el("div", { class: "list-item" }, el("span", { class: "text-muted", text: "Branch" }), el("span", { class: "mono", text: ints.github.branch })),
                    el("div", { class: "list-item" }, el("span", { class: "text-muted", text: "Token" }), badge(ints.github.tokenConfigured ? "Set in .env" : "Optional", ints.github.tokenConfigured ? "success" : "neutral"))
                )
            ),
            el("div", { class: "card" },
                el("div", { class: "flex-between mb-12" },
                    el("h2", { class: "card-title", text: "Jenkins CI/CD" }),
                    badge(ints.jenkins.status.replace(/_/g, " "), statusVariant(ints.jenkins.status))
                ),
                el("div", { class: "list-stack" },
                    el("div", { class: "list-item" }, el("span", { class: "text-muted", text: "Job Name" }), el("span", { class: "mono", text: ints.jenkins.job })),
                    el("div", { class: "list-item" }, el("span", { class: "text-muted", text: "URL Configured" }), badge(ints.jenkins.urlConfigured ? "Yes" : "No", ints.jenkins.urlConfigured ? "success" : "warning")),
                    el("div", { class: "list-item" }, el("span", { class: "text-muted", text: "Credentials" }), badge(ints.jenkins.credentialsConfigured ? "Set in .env" : "Not set", ints.jenkins.credentialsConfigured ? "success" : "neutral"))
                )
            ),
            el("div", { class: "card" },
                el("div", { class: "flex-between mb-12" },
                    el("h2", { class: "card-title", text: "AWS EC2 & CloudWatch" }),
                    badge(ints.aws.status.replace(/_/g, " "), statusVariant(ints.aws.status))
                ),
                el("div", { class: "list-stack" },
                    el("div", { class: "list-item" }, el("span", { class: "text-muted", text: "Region" }), el("span", { class: "mono", text: ints.aws.region || "Not set" })),
                    el("div", { class: "list-item" }, el("span", { class: "text-muted", text: "SDK Installed" }), badge(ints.aws.sdkInstalled ? "Yes" : "No", ints.aws.sdkInstalled ? "success" : "warning")),
                    el("div", { class: "list-item" }, el("span", { class: "text-muted", text: "Auth Configured" }), badge(ints.aws.credentialsConfigured ? "IAM / Env" : "Not set", ints.aws.credentialsConfigured ? "success" : "warning"))
                )
            )
        ));
    } catch (err) {
        clear(container);
        container.appendChild(errorState(err.message, () => renderSettings(container, ctx)));
    }
}
