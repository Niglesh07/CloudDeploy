import { api } from "../api.js";
import { iconSvg } from "../icons.js";
import { state, savePrefs } from "../state.js";
import {
    el, clear, badge, statusVariant, loadingState, errorState,
    pageHeader, formatUptime, formatDateTime
} from "../ui.js";

export async function renderHealth(container, ctx) {
    let pollTimer = null;

    function stopTimer() {
        if (pollTimer) {
            clearInterval(pollTimer);
            pollTimer = null;
        }
    }

    ctx.registerCleanup(stopTimer);

    async function load() {
        clear(container);
        container.appendChild(loadingState("Checking /health and platform dependencies…"));

        try {
            const t0 = performance.now();
            const [basicRes, detailsRes] = await Promise.all([
                api.getHealth(),
                api.getHealthDetails()
            ]);
            const roundTripMs = (performance.now() - t0).toFixed(1);
            const details = detailsRes.data;
            ctx.updateHeaderStatus(basicRes.status, null);

            clear(container);
            const intervalSelect = el("select", { class: "select", style: "width:auto;min-width:120px;" },
                [10, 15, 30, 60, 120].map(sec => el("option", { value: String(sec), selected: sec === state.prefs.refreshIntervalSec, text: `Every ${sec}s` }))
            );
            intervalSelect.addEventListener("change", () => {
                savePrefs({ refreshIntervalSec: Number(intervalSelect.value) });
                setupAutoRefresh();
            });

            const autoToggle = el("button", {
                class: `btn btn-sm ${state.prefs.healthAutoRefresh ? "btn-primary" : "btn-secondary"}`,
                type: "button",
                on: {
                    click: () => {
                        savePrefs({ healthAutoRefresh: !state.prefs.healthAutoRefresh });
                        setupAutoRefresh();
                        load();
                    }
                },
                text: state.prefs.healthAutoRefresh ? "Auto-Refresh: ON" : "Auto-Refresh: OFF"
            });

            container.appendChild(pageHeader({
                title: "Application Health Monitoring",
                subtitle: "Live probe against GET /health plus component readiness status",
                actions: [
                    autoToggle,
                    intervalSelect,
                    el("button", { class: "btn btn-secondary btn-sm", type: "button", on: { click: load } }, iconSvg("refresh", 14), "Check Now")
                ]
            }));

            container.appendChild(el("div", { class: "grid-kpi" },
                el("div", { class: "kpi-card" }, el("span", { class: "kpi-label", text: "Application Status" }), el("div", { class: "kpi-value text-success", text: basicRes.status }), el("span", { class: "kpi-meta", text: basicRes.message })),
                el("div", { class: "kpi-card" }, el("span", { class: "kpi-label", text: "API Response Time" }), el("div", { class: "kpi-value", text: `${roundTripMs} ms` }), el("span", { class: "kpi-meta", text: `Backend probe: ${details.responseTimeMs} ms` })),
                el("div", { class: "kpi-card" }, el("span", { class: "kpi-label", text: "Server Uptime" }), el("div", { class: "kpi-value", text: formatUptime(details.uptimeSeconds) }), el("span", { class: "kpi-meta", text: `Node ${details.nodeVersion}` })),
                el("div", { class: "kpi-card" }, el("span", { class: "kpi-label", text: "Last Health Check" }), el("div", { class: "kpi-value", style: "font-size:17px;", text: formatDateTime(details.checkedAt) }), el("span", { class: "kpi-meta", text: `${details.environment} • ${details.hostname}` }))
            ));

            container.appendChild(el("div", { class: "grid-2" },
                el("div", { class: "card" },
                    el("h2", { class: "card-title mb-12", text: "Component Status" }),
                    el("div", { class: "list-stack" },
                        Object.values(details.components).map(c => el("div", { class: "list-item" },
                            el("div", { class: "list-item-main" },
                                el("div", { class: "list-item-title", text: c.name }),
                                el("div", { class: "list-item-meta", text: c.details })
                            ),
                            badge(c.status.replace(/_/g, " "), statusVariant(c.status))
                        ))
                    )
                ),
                el("div", { class: "card" },
                    el("h2", { class: "card-title mb-12", text: "Live Host Memory & /health Payload" }),
                    el("div", { class: "list-stack mb-16" },
                        el("div", { class: "list-item" },
                            el("span", { class: "text-muted", text: "System Memory Used" }),
                            el("span", { class: "cell-strong mono", text: `${details.memory.systemUsedPercent}% (${details.memory.systemTotalMb - details.memory.systemFreeMb} / ${details.memory.systemTotalMb} MB)` })
                        ),
                        el("div", { class: "list-item" },
                            el("span", { class: "text-muted", text: "Process RSS / Heap Used" }),
                            el("span", { class: "cell-strong mono", text: `${details.memory.processRssMb} MB / ${details.memory.processHeapUsedMb} MB` })
                        ),
                        el("div", { class: "list-item" },
                            el("span", { class: "text-muted", text: "CPU Load Average (1m / 5m / 15m)" }),
                            el("span", { class: "cell-strong mono", text: `${details.cpu.loadAvg1m} / ${details.cpu.loadAvg5m} / ${details.cpu.loadAvg15m}` })
                        )
                    ),
                    el("div", { class: "form-label mb-12", text: "GET /health Response" }),
                    el("pre", { class: "code-block", text: JSON.stringify(basicRes, null, 2) })
                )
            ));
        } catch (err) {
            clear(container);
            ctx.updateHeaderStatus("DOWN", null);
            container.appendChild(errorState(err.message, load));
        }
    }

    function setupAutoRefresh() {
        stopTimer();
        if (state.prefs.healthAutoRefresh) {
            pollTimer = setInterval(load, state.prefs.refreshIntervalSec * 1000);
        }
    }

    await load();
    setupAutoRefresh();
}
