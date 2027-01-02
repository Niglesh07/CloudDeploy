import { api } from "../api.js";
import { iconSvg } from "../icons.js";
import { renderDeploymentChart } from "../charts.js";
import {
    el, clear, badge, banner, statusVariant, loadingState, errorState,
    pageHeader, formatUptime, formatRelativeTime
} from "../ui.js";

function kpiCard({ label, value, meta, icon, tone = "primary", tag }) {
    return el("div", { class: "kpi-card" },
        el("div", { class: "kpi-top" },
            el("span", { class: "kpi-label", text: label }),
            el("span", { class: `kpi-icon ${tone}` }, iconSvg(icon, 16))
        ),
        el("div", { class: "kpi-value", text: value }),
        el("div", { class: "kpi-meta" },
            tag ? badge(tag.label, tag.variant) : null,
            el("span", { text: meta })
        )
    );
}

export async function renderDashboard(container, ctx) {
    clear(container);
    container.appendChild(loadingState("Loading platform overview…"));

    try {
        const res = await api.getOverview();
        const data = res.data;
        ctx.updateHeaderStatus(data.server.status, data.unreadNotifications);

        clear(container);
        container.appendChild(pageHeader({
            title: "Dashboard Overview",
            subtitle: `Project: CloudDeploy • Environment: ${data.server.environment} • Host: ${data.server.hostname}`,
            actions: [
                el("button", { class: "btn btn-secondary btn-sm", type: "button", on: { click: () => ctx.navigate("deployments") } }, iconSvg("deployments", 14), "Deployments"),
                el("button", { class: "btn btn-primary btn-sm", type: "button", on: { click: () => ctx.navigate("tasks") } }, iconSvg("plus", 14), "Manage Tasks")
            ]
        }));

        if (data.stats.demoDeployments > 0 || data.infrastructure.docker.mode === "demo" || data.infrastructure.aws.mode === "not_configured") {
            container.appendChild(banner({
                variant: "info",
                title: "Live Server Telemetry + Clearly Labelled Demo / Unconfigured Integrations",
                text: "Application health, uptime, memory, CPU load, and tasks are live. Configure AWS, Jenkins, or Docker Engine on the backend (see Settings) to replace demo records and integration-required states with live infrastructure metrics."
            }));
        }

        // KPI Row 1 (Deployments & Containers)
        const kpiRow1 = el("div", { class: "grid-kpi" },
            kpiCard({
                label: "Total Deployments",
                value: String(data.stats.totalDeployments),
                meta: data.stats.demoDeployments > 0 ? `${data.stats.demoDeployments} demo seed` : "Recorded builds",
                icon: "deployments",
                tone: "primary",
                tag: data.stats.demoDeployments > 0 ? { label: "Demo", variant: "warning" } : null
            }),
            kpiCard({
                label: "Successful Deployments",
                value: String(data.stats.successfulDeployments),
                meta: data.stats.demoDeployments > 0 ? "Includes demo history" : "Verified releases",
                icon: "check",
                tone: "success"
            }),
            kpiCard({
                label: "Failed Deployments",
                value: String(data.stats.failedDeployments),
                meta: "Inspect in Logs & Investigation",
                icon: "alert",
                tone: data.stats.failedDeployments > 0 ? "error" : "success"
            }),
            kpiCard({
                label: "Running Containers",
                value: data.stats.runningContainers === null ? "—" : String(data.stats.runningContainers),
                meta: data.stats.dockerMode === "live" ? "Live Docker Engine" : "Docker not connected",
                icon: "docker",
                tone: data.stats.dockerMode === "live" ? "success" : "info",
                tag: { label: data.stats.dockerMode === "live" ? "Live" : "Demo", variant: statusVariant(data.stats.dockerMode) }
            })
        );

        // KPI Row 2 (Live Server Telemetry)
        const kpiRow2 = el("div", { class: "grid-kpi" },
            kpiCard({
                label: "Application Uptime",
                value: formatUptime(data.stats.uptimeSeconds),
                meta: "Live Node.js process",
                icon: "clock",
                tone: "success",
                tag: { label: "Live", variant: "success" }
            }),
            kpiCard({
                label: "CPU Load (1m avg)",
                value: String(data.stats.cpuLoad1m),
                meta: `${data.server.cpu.cores} core(s) • ${data.server.cpu.platform}`,
                icon: "cpu",
                tone: "info",
                tag: { label: "Host", variant: "info" }
            }),
            kpiCard({
                label: "Memory Utilization",
                value: `${data.stats.memoryUsedPercent}%`,
                meta: `App RSS: ${data.server.memory.processRssMb} MB`,
                icon: "health",
                tone: data.stats.memoryUsedPercent > 85 ? "error" : data.stats.memoryUsedPercent > 70 ? "warning" : "success",
                tag: { label: "Live", variant: "success" }
            }),
            kpiCard({
                label: "Server Status",
                value: data.server.status,
                meta: `${data.stats.tasks.pending} pending task(s) • ${data.stats.tasks.completionRate}% done`,
                icon: "shield",
                tone: "success",
                tag: { label: "Healthy", variant: "success" }
            })
        );

        container.appendChild(kpiRow1);
        container.appendChild(kpiRow2);

        // Charts & Pipeline Summary
        const mainRow = el("div", { class: "grid-main-side" },
            el("div", { class: "card" },
                el("div", { class: "card-header" },
                    el("div", {},
                        el("h2", { class: "card-title" }, "Deployment Activity", data.deploymentActivity.isDemo ? badge("Demo Data", "warning") : badge("Live", "success")),
                        el("p", { class: "card-subtitle", text: "Deployments across the last 7 days" })
                    ),
                    el("button", { class: "btn btn-ghost btn-sm", type: "button", on: { click: () => ctx.navigate("deployments") }, text: "View all" })
                ),
                renderDeploymentChart(data.deploymentActivity.series)
            ),
            el("div", { class: "card" },
                el("div", { class: "card-header" },
                    el("div", {},
                        el("h2", { class: "card-title" }, "CI/CD Pipeline Status", badge(data.pipeline.mode === "live" ? "Live" : "Demo Topology", statusVariant(data.pipeline.mode))),
                        el("p", { class: "card-subtitle", text: data.pipeline.name })
                    ),
                    el("button", { class: "btn btn-ghost btn-sm", type: "button", on: { click: () => ctx.navigate("pipeline") }, text: "Inspect" })
                ),
                el("div", { class: "list-stack" },
                    el("div", { class: "list-item" },
                        el("div", { class: "list-item-main" },
                            el("div", { class: "list-item-title", text: "Current Stage" }),
                            el("div", { class: "list-item-meta", text: data.pipeline.currentStage })
                        ),
                        badge(data.pipeline.status.replace(/_/g, " "), statusVariant(data.pipeline.status))
                    ),
                    el("div", { class: "list-item" },
                        el("div", { class: "list-item-main" },
                            el("div", { class: "list-item-title", text: "Pipeline Stages Mapped" }),
                            el("div", { class: "list-item-meta", text: "GitHub → Jenkins → Checkout → Install → Test → Docker → EC2 → Nginx → /health" })
                        ),
                        badge(`${data.pipeline.stages.length} stages`, "primary")
                    ),
                    el("div", { class: "list-item" },
                        el("div", { class: "list-item-main" },
                            el("div", { class: "list-item-title", text: "Task Completion" }),
                            el("div", { class: "list-item-meta", text: `${data.stats.tasks.completed} of ${data.stats.tasks.total} tasks completed` }),
                            el("div", { class: "progress-track mt-12" },
                                el("div", { class: "progress-fill success", style: `width:${data.stats.tasks.completionRate}%` })
                            )
                        )
                    )
                )
            )
        );
        container.appendChild(mainRow);

        // Recent Deployments & Application Health
        const midRow = el("div", { class: "grid-main-side" },
            el("div", { class: "card" },
                el("div", { class: "card-header" },
                    el("div", {},
                        el("h2", { class: "card-title", text: "Recent Deployments" }),
                        el("p", { class: "card-subtitle", text: "Latest version rollouts and build statuses" })
                    )
                ),
                el("div", { class: "table-wrap" },
                    el("table", { class: "data-table" },
                        el("thead", {},
                            el("tr", {},
                                el("th", { text: "Version" }),
                                el("th", { text: "Environment" }),
                                el("th", { text: "Commit" }),
                                el("th", { text: "Status" }),
                                el("th", { text: "Started" })
                            )
                        ),
                        el("tbody", {},
                            data.recentDeployments.map(dep => el("tr", {},
                                el("td", { class: "cell-strong mono" }, dep.version, dep.isDemo ? " " : "", dep.isDemo ? badge("Demo", "neutral") : null),
                                el("td", { text: dep.environment }),
                                el("td", { class: "mono", text: dep.commitId || "—" }),
                                el("td", {}, badge(dep.status, statusVariant(dep.status))),
                                el("td", { text: formatRelativeTime(dep.startedAt) })
                            ))
                        )
                    )
                )
            ),
            el("div", { class: "card" },
                el("div", { class: "card-header" },
                    el("div", {},
                        el("h2", { class: "card-title", text: "Application Health" }),
                        el("p", { class: "card-subtitle", text: "Real component readiness checks" })
                    ),
                    el("button", { class: "btn btn-ghost btn-sm", type: "button", on: { click: () => ctx.navigate("health") }, text: "Details" })
                ),
                el("div", { class: "list-stack" },
                    Object.values(data.health).map(comp => el("div", { class: "list-item" },
                        el("div", { class: "list-item-main" },
                            el("div", { class: "list-item-title", text: comp.name }),
                            el("div", { class: "list-item-meta", text: comp.details })
                        ),
                        badge(comp.status.replace(/_/g, " "), statusVariant(comp.status))
                    ))
                )
            )
        );
        container.appendChild(midRow);

        // Infrastructure Overview, Recent Activity & System Alerts
        const bottomRow = el("div", { class: "grid-2" },
            el("div", { class: "card" },
                el("div", { class: "card-header" },
                    el("h2", { class: "card-title", text: "Recent Activities" }),
                    el("button", { class: "btn btn-ghost btn-sm", type: "button", on: { click: () => ctx.navigate("activity") }, text: "Feed" })
                ),
                data.recentActivity.length
                    ? el("div", { class: "list-stack" },
                        data.recentActivity.slice(0, 6).map(act => el("div", { class: "list-item" },
                            el("div", { class: "list-item-main" },
                                el("div", { class: "list-item-title", text: `${act.action}${act.target ? `: ${act.target}` : ""}` }),
                                el("div", { class: "list-item-meta", text: `${act.category} • ${formatRelativeTime(act.createdAt)}` })
                            ),
                            badge(act.severity, statusVariant(act.severity))
                        ))
                    )
                    : el("p", { class: "text-muted", style: "margin:0;font-size:13px;", text: "No actions recorded yet. Create a task or interact with the platform to populate the audit trail." })
            ),
            el("div", { class: "card" },
                el("div", { class: "card-header" },
                    el("h2", { class: "card-title", text: "System Alerts" }),
                    el("button", { class: "btn btn-ghost btn-sm", type: "button", on: { click: () => ctx.navigate("activity") }, text: "Notifications" })
                ),
                data.alerts.length
                    ? el("div", { class: "list-stack" },
                        data.alerts.map(al => el("div", { class: "list-item" },
                            el("div", { class: "list-item-main" },
                                el("div", { class: "list-item-title", text: al.title }),
                                el("div", { class: "list-item-meta", text: al.message })
                            ),
                            badge(al.severity, statusVariant(al.severity))
                        ))
                    )
                    : el("p", { class: "text-muted", style: "margin:0;font-size:13px;", text: "No active warning or error alerts." })
            )
        );
        container.appendChild(bottomRow);
    } catch (err) {
        clear(container);
        container.appendChild(errorState(err.message, () => renderDashboard(container, ctx)));
    }
}
