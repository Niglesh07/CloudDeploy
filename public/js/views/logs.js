import { api } from "../api.js";
import { iconSvg } from "../icons.js";
import {
    el, clear, badge, banner, statusVariant, loadingState, errorState,
    emptyState, toast, pageHeader, formatDateTime
} from "../ui.js";

function levelVariant(level) {
    const l = String(level || "").toUpperCase();
    if (l === "ERROR") return "error";
    if (l === "WARNING") return "warning";
    if (l === "DEBUG") return "neutral";
    return "info";
}

export async function renderLogs(container, ctx) {
    let source = "all";
    let level = "all";
    let search = ctx.globalSearch || "";
    let date = "";

    async function load() {
        clear(container);
        container.appendChild(loadingState("Loading logs and running investigation analysis…"));

        try {
            const res = await api.getLogs({ source, level, search, date, limit: 200 });
            const data = res.data;
            const inv = data.investigation;

            clear(container);

            async function handleDownload() {
                try {
                    const blob = await api.downloadLogsCsv({ source, level, search, date });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement("a");
                    a.href = url;
                    a.download = "clouddeploy-logs.csv";
                    document.body.appendChild(a);
                    a.click();
                    a.remove();
                    URL.revokeObjectURL(url);
                    toast("Logs exported as CSV.", "success");
                } catch (err) {
                    toast(err.message, "error", 4800);
                }
            }

            container.appendChild(pageHeader({
                title: "Logs & Investigation",
                subtitle: "Centralized application, deployment, Docker, Jenkins, and Nginx logs",
                actions: [
                    el("button", { class: "btn btn-secondary btn-sm", type: "button", on: { click: handleDownload } }, iconSvg("download", 14), "Download CSV"),
                    el("button", { class: "btn btn-secondary btn-sm", type: "button", on: { click: load } }, iconSvg("refresh", 14), "Refresh")
                ]
            }));

            // Source availability bar
            const srcBadges = Object.entries(data.sourceAvailability).map(([k, v]) =>
                badge(`${k.replace("_", " ")}: ${v.mode.replace("_", " ")}`, statusVariant(v.mode))
            );
            container.appendChild(el("div", { class: "flex-row mb-16" }, srcBadges));

            // Investigation Summary (Facts strictly separated from Suggestions)
            container.appendChild(el("div", { class: "card mb-16" },
                el("div", { class: "card-header" },
                    el("h2", { class: "card-title" }, "Investigation Summary", badge(inv.hasIssues ? "Issues Detected" : "Clear", inv.hasIssues ? "warning" : "success")),
                    el("span", { class: "text-muted", style: "font-size:12px;", text: "Detected facts are strictly separated from suggested causes" })
                ),
                el("div", { class: "grid-2", style: "margin-bottom:0;" },
                    el("div", {},
                        el("div", { class: "form-label mb-12", text: "Detected Facts (Verified from Logs)" }),
                        el("ul", { style: "margin:0;padding-left:18px;font-size:13px;color:var(--text-primary);" },
                            inv.detectedFacts.map(f => el("li", { style: "margin-bottom:5px;", text: f }))
                        ),
                        inv.affectedComponents.length
                            ? el("div", { class: "flex-row mt-12" },
                                inv.affectedComponents.map(c => badge(`${c.name} (${c.count})`, "warning"))
                            )
                            : null
                    ),
                    el("div", {},
                        el("div", { class: "form-label mb-12", text: "Possible Root Causes & Investigation Steps (Suggestions)" }),
                        inv.suggestedRootCauses.length
                            ? el("div", { class: "mb-12" },
                                inv.suggestedRootCauses.map(r => el("p", { style: "margin:0 0 6px;font-size:12.5px;color:var(--text-secondary);", text: `• ${r}` }))
                            )
                            : null,
                        el("ul", { style: "margin:0;padding-left:18px;font-size:12.5px;color:var(--text-muted);" },
                            inv.recommendedSteps.map(s => el("li", { style: "margin-bottom:4px;", text: s }))
                        )
                    )
                )
            ));

            // Filters
            const sourceSelect = el("select", { class: "select" }, [
                ["all", "All sources"],
                ["application", "Application logs"],
                ["deployments", "Deployment logs"],
                ["docker", "Docker container logs"],
                ["jenkins", "Jenkins build logs"],
                ["nginx_access", "Nginx access logs"],
                ["nginx_error", "Nginx error logs"]
            ].map(([val, lbl]) => el("option", { value: val, selected: val === source, text: lbl })));

            const levelSelect = el("select", { class: "select" },
                ["all", "INFO", "WARNING", "ERROR", "DEBUG"].map(v => el("option", { value: v, selected: v === level, text: v === "all" ? "All severities" : v }))
            );

            const dateInput = el("input", { class: "input", type: "date", style: "width:auto;", value: date });
            const searchInput = el("input", { class: "input", type: "search", placeholder: "Search keyword or component…", value: search });

            sourceSelect.addEventListener("change", () => { source = sourceSelect.value; load(); });
            levelSelect.addEventListener("change", () => { level = levelSelect.value; load(); });
            dateInput.addEventListener("change", () => { date = dateInput.value; load(); });
            searchInput.addEventListener("keydown", e => { if (e.key === "Enter") { search = searchInput.value; load(); } });

            const logsCard = el("div", { class: "card" },
                el("div", { class: "filter-bar" },
                    sourceSelect,
                    levelSelect,
                    dateInput,
                    searchInput,
                    el("button", {
                        class: "btn btn-secondary btn-sm",
                        type: "button",
                        on: { click: () => { search = searchInput.value; load(); } }
                    }, "Apply"),
                    el("span", { class: "text-muted", style: "margin-left:auto;font-size:12px;", text: `${data.totalMatched} matched` })
                )
            );

            if (!data.items.length) {
                if (source !== "all" && data.sourceAvailability[source]?.mode !== "live") {
                    logsCard.appendChild(banner({
                        variant: "info",
                        title: `Source "${source}" unavailable`,
                        text: data.sourceAvailability[source]?.message || "Configure this integration on the server to stream logs."
                    }));
                }
                logsCard.appendChild(emptyState({ icon: "logs", title: "No log entries found", description: "Try widening your severity, date, or keyword filters." }));
            } else {
                const viewer = el("div", { class: "log-viewer" },
                    data.items.map(entry => el("div", { class: `log-row level-${entry.level}` },
                        el("span", { class: "log-time", text: formatDateTime(entry.timestamp) }),
                        badge(entry.level, levelVariant(entry.level)),
                        el("span", { class: "log-source", text: entry.component || entry.source }),
                        el("span", { class: "log-msg", text: entry.message }),
                        el("button", {
                            class: "btn btn-ghost btn-sm",
                            type: "button",
                            style: "height:24px;padding:0 6px;",
                            title: "Copy log entry",
                            on: {
                                click: async () => {
                                    try {
                                        await navigator.clipboard.writeText(`[${entry.timestamp}] [${entry.level}] [${entry.component || entry.source}] ${entry.message}`);
                                        toast("Log entry copied.", "success", 2000);
                                    } catch {
                                        toast("Clipboard unavailable in this browser context.", "warning");
                                    }
                                }
                            }
                        }, iconSvg("copy", 13))
                    ))
                );
                logsCard.appendChild(viewer);
            }

            container.appendChild(logsCard);
        } catch (err) {
            clear(container);
            container.appendChild(errorState(err.message, load));
        }
    }

    await load();
}
