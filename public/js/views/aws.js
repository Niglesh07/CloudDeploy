import { api } from "../api.js";
import { iconSvg } from "../icons.js";
import { renderLineChart } from "../charts.js";
import {
    el, clear, badge, banner, statusVariant, loadingState, errorState,
    pageHeader
} from "../ui.js";

export async function renderAws(container) {
    let range = "3h";

    async function load() {
        clear(container);
        container.appendChild(loadingState("Querying AWS integration status…"));

        try {
            const res = await api.getAwsOverview(range);
            const data = res.data;

            clear(container);
            const rangeSelect = el("select", { class: "select", style: "width:auto;min-width:110px;" },
                ["1h", "3h", "12h", "1d", "7d"].map(r => el("option", { value: r, selected: r === range, text: `Last ${r}` }))
            );
            rangeSelect.addEventListener("change", () => { range = rangeSelect.value; load(); });

            container.appendChild(pageHeader({
                title: "AWS Infrastructure Monitoring",
                subtitle: "Amazon EC2 instance status and CloudWatch telemetry (server-side SDK only)",
                actions: [
                    rangeSelect,
                    badge(data.connected ? "Live AWS" : "Integration Required", statusVariant(data.mode)),
                    el("button", { class: "btn btn-secondary btn-sm", type: "button", on: { click: load } }, iconSvg("refresh", 14), "Refresh")
                ]
            }));

            if (!data.connected) {
                container.appendChild(banner({
                    variant: data.mode === "error" ? "error" : "info",
                    title: data.mode === "error" ? "AWS Request Failed" : "AWS Integration Required",
                    text: data.message
                }));

                const setupItems = (data.setupGuide || []).map(step => el("li", { style: "margin-bottom:6px;color:var(--text-secondary);", text: step }));
                container.appendChild(el("div", { class: "grid-2" },
                    el("div", { class: "card" },
                        el("h2", { class: "card-title mb-12", text: "Configured Environment References" }),
                        el("div", { class: "list-stack" },
                            [
                                ["AWS Region", data.configuredMetadata?.region || "Not set"],
                                ["EC2 Instance ID", data.configuredMetadata?.instanceId || "Not set"],
                                ["Instance Type", data.configuredMetadata?.instanceType || "Not set"],
                                ["Availability Zone", data.configuredMetadata?.availabilityZone || "Not set"],
                                ["Public IP", data.configuredMetadata?.publicIp || "Not set"],
                                ["CloudWatch Dashboard", data.configuredMetadata?.cloudWatchDashboard || "Not set"],
                                ["CloudWatch Alarm", data.configuredMetadata?.cloudWatchAlarm || "Not set"]
                            ].map(([label, val]) => el("div", { class: "list-item" },
                                el("span", { class: "text-muted", text: label }),
                                el("span", { class: "mono cell-strong", text: val })
                            ))
                        )
                    ),
                    el("div", { class: "card" },
                        el("h2", { class: "card-title mb-12", text: "Connect Live EC2 & CloudWatch" }),
                        el("p", { class: "text-muted", style: "margin:0 0 10px;font-size:13px;", text: "No fabricated live metrics are shown when AWS is disconnected. Never store AWS access keys or secret keys in frontend code." }),
                        el("ol", { style: "margin:0;padding-left:18px;font-size:13px;" }, setupItems)
                    )
                ));
                return;
            }

            // Live AWS instance summary
            const inst = data.instance || {};
            container.appendChild(el("div", { class: "grid-kpi" },
                el("div", { class: "kpi-card" }, el("span", { class: "kpi-label", text: "Instance State" }), el("div", { class: "kpi-value", text: inst.state || "—" }), el("span", { class: "kpi-meta", text: inst.instanceId || "—" })),
                el("div", { class: "kpi-card" }, el("span", { class: "kpi-label", text: "Instance Type" }), el("div", { class: "kpi-value mono", text: inst.instanceType || "—" }), el("span", { class: "kpi-meta", text: inst.availabilityZone || "—" })),
                el("div", { class: "kpi-card" }, el("span", { class: "kpi-label", text: "Public IP" }), el("div", { class: "kpi-value mono", style: "font-size:18px;", text: inst.publicIp || "—" }), el("span", { class: "kpi-meta", text: `Private: ${inst.privateIp || "—"}` })),
                el("div", { class: "kpi-card" }, el("span", { class: "kpi-label", text: "Status Checks" }), el("div", { class: "kpi-value", style: "font-size:18px;", text: `${inst.systemStatus || "—"} / ${inst.instanceStatus || "—"}` }), el("span", { class: "kpi-meta", text: "System / Instance" }))
            ));

            container.appendChild(el("div", { class: "grid-2" },
                el("div", { class: "card" },
                    el("div", { class: "card-header" },
                        el("h2", { class: "card-title", text: "CloudWatch CPU Utilization (%)" }),
                        badge(range, "info")
                    ),
                    renderLineChart({ points: data.metrics.cpuUtilization, color: "var(--primary)", unit: "%", label: "CPU Utilization" })
                ),
                el("div", { class: "card" },
                    el("div", { class: "card-header" },
                        el("h2", { class: "card-title", text: "Network Traffic (Bytes In)" }),
                        badge(range, "info")
                    ),
                    renderLineChart({ points: data.metrics.networkIn, color: "var(--success)", unit: "B", label: "Network In" })
                )
            ));

            if (data.alarms.length) {
                container.appendChild(el("div", { class: "card" },
                    el("h2", { class: "card-title mb-12", text: "CloudWatch Alarms" }),
                    el("div", { class: "list-stack" },
                        data.alarms.map(a => el("div", { class: "list-item" },
                            el("div", { class: "list-item-main" },
                                el("div", { class: "list-item-title", text: a.name }),
                                el("div", { class: "list-item-meta", text: a.reason || `Metric: ${a.metricName} • Threshold: ${a.threshold}` })
                            ),
                            badge(a.state, statusVariant(a.state))
                        ))
                    )
                ));
            }
        } catch (err) {
            clear(container);
            container.appendChild(errorState(err.message, load));
        }
    }

    await load();
}
