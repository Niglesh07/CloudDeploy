import { api } from "../api.js";
import { iconSvg } from "../icons.js";
import {
    el, clear, badge, banner, statusVariant, loadingState, errorState,
    pageHeader, formatDateTime
} from "../ui.js";

export async function renderPipeline(container) {
    clear(container);
    container.appendChild(loadingState("Loading CI/CD pipeline…"));

    try {
        const res = await api.getPipeline();
        const data = res.data;
        let selectedStage = data.stages[0] || null;

        clear(container);
        container.appendChild(pageHeader({
            title: "CI/CD Pipeline Visualization",
            subtitle: `Pipeline: ${data.pipelineName} • Current stage: ${data.currentStage}`,
            actions: [
                badge(
                    data.mode === "live"
                        ? "Live Jenkins"
                        : data.mode === "error"
                            ? "Jenkins Error"
                            : data.mode === "not_configured"
                                ? "Not Configured"
                                : "Demo Topology",
                    statusVariant(data.mode)
                )
            ]
        }));

        if (data.mode !== "live") {
            container.appendChild(banner({
                variant: data.mode === "error" ? "error" : "info",
                title: data.mode === "error" ? "Jenkins Connection Error" : "Jenkins Live Feed Not Connected",
                text: data.message
            }));
        }

        // Metadata bar
        container.appendChild(el("div", { class: "grid-kpi" },
            el("div", { class: "kpi-card" },
                el("span", { class: "kpi-label", text: "Build Number" }),
                el("div", { class: "kpi-value mono", text: data.buildNumber ? `#${data.buildNumber}` : "—" }),
                el("span", { class: "kpi-meta", text: data.status.replace(/_/g, " ") })
            ),
            el("div", { class: "kpi-card" },
                el("span", { class: "kpi-label", text: "Latest Commit" }),
                el("div", { class: "kpi-value mono", text: data.commit?.sha || "—" }),
                el("span", { class: "kpi-meta", text: data.commit?.author || "—" })
            ),
            el("div", { class: "kpi-card" },
                el("span", { class: "kpi-label", text: "Last Run" }),
                el("div", { class: "kpi-value", style: "font-size:18px;", text: data.lastRunAt ? formatDateTime(data.lastRunAt) : "Not connected" }),
                el("span", { class: "kpi-meta", text: data.durationSeconds ? `${data.durationSeconds}s total` : "Awaiting Jenkins" })
            ),
            el("div", { class: "kpi-card" },
                el("span", { class: "kpi-label", text: "Commit Message" }),
                el("div", { class: "kpi-value", style: "font-size:13.5px;font-weight:500;", text: data.commit?.message || "—" }),
                el("span", { class: "kpi-meta", text: data.commit?.isDemo ? "Reference commit" : "GitHub API" })
            )
        ));

        // Interactive stage details panel
        const stageDetailBox = el("div", { class: "card mb-16" });

        function renderStageDetail() {
            clear(stageDetailBox);
            if (!selectedStage) return;
            stageDetailBox.appendChild(el("div", { class: "flex-between" },
                el("div", {},
                    el("div", { class: "card-title" }, `Stage ${selectedStage.id}: ${selectedStage.name}`, badge(selectedStage.status.replace(/_/g, " "), statusVariant(selectedStage.status))),
                    el("p", { class: "card-subtitle", text: selectedStage.description })
                ),
                el("div", { class: "flex-row" },
                    badge(selectedStage.tool, "primary"),
                    selectedStage.durationSeconds ? badge(`${selectedStage.isDemo ? "~" : ""}${selectedStage.durationSeconds}s${selectedStage.isDemo ? " est" : ""}`, "neutral") : null
                )
            ));
        }

        // Visual 10-stage connected pipeline
        const track = el("div", { class: "pipeline-track" });
        const stageNodes = [];

        data.stages.forEach((stage, idx) => {
            const btn = el("button", {
                type: "button",
                class: `pipeline-stage status-${stage.status} ${idx === 0 ? "active" : ""}`,
                on: {
                    click: () => {
                        selectedStage = stage;
                        stageNodes.forEach(n => n.classList.remove("active"));
                        btn.classList.add("active");
                        renderStageDetail();
                    }
                }
            },
                el("div", { class: "stage-index" },
                    el("span", { text: `STAGE ${stage.id}` }),
                    badge(stage.status === "not_connected" ? "idle" : stage.status, statusVariant(stage.status))
                ),
                el("div", { class: "stage-name", text: stage.name }),
                el("div", { class: "stage-tool", text: `${stage.tool}${stage.durationSeconds ? ` • ${stage.isDemo ? "~" : ""}${stage.durationSeconds}s` : ""}` })
            );
            stageNodes.push(btn);
            track.appendChild(btn);

            if (idx < data.stages.length - 1) {
                track.appendChild(el("div", { class: "stage-connector" }, iconSvg("arrowRight", 16)));
            }
        });

        container.appendChild(el("div", { class: "card mb-16" },
            el("div", { class: "card-header" },
                el("div", {},
                    el("h2", { class: "card-title", text: "10-Stage Delivery Pipeline" }),
                    el("p", { class: "card-subtitle", text: "Click any stage to inspect its role and status" })
                )
            ),
            track
        ));

        renderStageDetail();
        container.appendChild(stageDetailBox);

        // Error details if any
        if (data.errorDetails) {
            container.appendChild(banner({
                variant: "error",
                title: "Build Failure Detected",
                text: data.errorDetails
            }));
        }

        // Pipeline History
        container.appendChild(el("div", { class: "card" },
            el("div", { class: "card-header" },
                el("h2", { class: "card-title" }, "Pipeline Build History", data.history.some(h => h.isDemo) ? badge("Demo History", "warning") : badge("Live Jenkins", "success"))
            ),
            el("div", { class: "table-wrap" },
                el("table", { class: "data-table" },
                    el("thead", {}, el("tr", {},
                        el("th", { text: "Build" }),
                        el("th", { text: "Status" }),
                        el("th", { text: "Duration" }),
                        el("th", { text: "Executed" }),
                        el("th", { text: "Source" })
                    )),
                    el("tbody", {},
                        data.history.map(b => el("tr", {},
                            el("td", { class: "cell-strong mono", text: `#${b.number}` }),
                            el("td", {}, badge(b.status, statusVariant(b.status))),
                            el("td", { text: b.durationSeconds ? `${b.durationSeconds}s` : "—" }),
                            el("td", { text: formatDateTime(b.timestamp) }),
                            el("td", {}, b.isDemo ? badge("Demo", "warning") : badge("Jenkins", "success"))
                        ))
                    )
                )
            )
        ));
    } catch (err) {
        clear(container);
        container.appendChild(errorState(err.message, () => renderPipeline(container)));
    }
}
