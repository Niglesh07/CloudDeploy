import { api } from "../api.js";
import { iconSvg } from "../icons.js";
import {
    el, clear, badge, banner, statusVariant, loadingState, errorState,
    emptyState, openModal, closeModal, toast, pageHeader, formatDateTime
} from "../ui.js";

function showDeploymentLogsModal(dep) {
    const logLines = (dep.logs || []).map(l => `[${l.timestamp}] [${l.level}] ${l.message}`).join("\n");
    openModal({
        title: `Deployment ${dep.version} (${dep.environment})`,
        large: true,
        body: el("div", {},
            el("div", { class: "flex-row mb-12" },
                badge(dep.status, statusVariant(dep.status)),
                dep.isDemo ? badge("Demo Record", "warning") : badge("Live Record", "info"),
                dep.commitId ? badge(`Commit ${dep.commitId}`, "neutral") : null,
                dep.buildNumber ? badge(`Build #${dep.buildNumber}`, "neutral") : null
            ),
            el("p", { class: "text-muted", style: "margin:0 0 12px;font-size:12.5px;", text: dep.notes || "No notes provided." }),
            el("pre", { class: "code-block", text: logLines || "No log lines recorded for this deployment." })
        ),
        footer: [
            el("button", { class: "btn btn-secondary", type: "button", on: { click: closeModal }, text: "Close" })
        ]
    });
}

function showTriggerModal(jenkinsConfigured, onDone) {
    const versionInput = el("input", { class: "input", placeholder: "e.g. v1.0.5" });
    const envSelect = el("select", { class: "select" },
        el("option", { value: "staging", text: "staging" }),
        el("option", { value: "development", text: "development" }),
        el("option", { value: "production", text: "production" })
    );
    const branchInput = el("input", { class: "input", value: "main" });
    const commitInput = el("input", { class: "input mono", placeholder: "Optional 7-40 char SHA" });
    const notesInput = el("textarea", { class: "textarea", placeholder: "Release notes or change summary" });

    const body = el("div", {},
        !jenkinsConfigured ? banner({
            variant: "warning",
            title: "Jenkins CI/CD Not Configured",
            text: "No fake successful deployment will be simulated. Submitting requires ADMIN_API_KEY and will honestly return HTTP 503 with a PENDING request record."
        }) : null,
        el("div", { class: "form-grid" },
            el("div", { class: "form-field" }, el("label", { class: "form-label", text: "Version" }), versionInput),
            el("div", { class: "form-field" }, el("label", { class: "form-label", text: "Environment" }), envSelect),
            el("div", { class: "form-field" }, el("label", { class: "form-label", text: "Branch" }), branchInput),
            el("div", { class: "form-field" }, el("label", { class: "form-label", text: "Commit ID" }), commitInput)
        ),
        el("div", { class: "form-field" }, el("label", { class: "form-label", text: "Notes" }), notesInput)
    );

    openModal({
        title: "Start Deployment",
        body,
        footer: [
            el("button", { class: "btn btn-secondary", type: "button", on: { click: closeModal }, text: "Cancel" }),
            el("button", {
                class: "btn btn-primary",
                type: "button",
                on: {
                    click: async () => {
                        try {
                            await api.triggerDeployment({
                                version: versionInput.value.trim(),
                                environment: envSelect.value,
                                branch: branchInput.value.trim() || "main",
                                commitId: commitInput.value.trim(),
                                notes: notesInput.value.trim()
                            });
                            toast("Deployment triggered in Jenkins.", "success");
                            closeModal();
                            onDone();
                        } catch (err) {
                            toast(err.message, err.status === 503 ? "warning" : "error", 5200);
                            if (err.status === 503) {
                                closeModal();
                                onDone();
                            }
                        }
                    }
                }
            }, iconSvg("deployments", 14), "Start Deployment")
        ]
    });
}

export async function renderDeployments(container, ctx) {
    clear(container);
    container.appendChild(loadingState("Loading deployments…"));

    let envFilter = "all";
    let statusFilter = "all";
    let searchQuery = ctx.globalSearch || "";

    async function load() {
        try {
            const res = await api.getDeployments({ environment: envFilter, status: statusFilter, search: searchQuery });
            const data = res.data;

            clear(container);
            container.appendChild(pageHeader({
                title: "Deployment Management",
                subtitle: "Track build status, versions, commits, environments, and deployment logs",
                actions: [
                    el("button", { class: "btn btn-primary btn-sm", type: "button", on: { click: () => showTriggerModal(data.jenkinsConfigured, load) } }, iconSvg("plus", 14), "Start Deployment")
                ]
            }));

            if (!data.jenkinsConfigured) {
                container.appendChild(banner({
                    variant: "info",
                    title: "Demo Deployment History Active",
                    text: "Sample records referencing real CloudDeploy commits are clearly labelled as Demo. Real deployments require JENKINS_URL, JENKINS_JOB, and ADMIN_API_KEY."
                }));
            }

            // Summary KPIs
            const s = data.summary;
            container.appendChild(el("div", { class: "grid-kpi" },
                el("div", { class: "kpi-card" }, el("span", { class: "kpi-label", text: "Total Deployments" }), el("div", { class: "kpi-value", text: String(s.total) }), el("span", { class: "kpi-meta", text: `${s.demoCount} demo record(s)` })),
                el("div", { class: "kpi-card" }, el("span", { class: "kpi-label", text: "Successful" }), el("div", { class: "kpi-value text-success", text: String(s.successful) }), el("span", { class: "kpi-meta", text: `${s.successRate}% success rate` })),
                el("div", { class: "kpi-card" }, el("span", { class: "kpi-label", text: "Failed" }), el("div", { class: "kpi-value text-error", text: String(s.failed) }), el("span", { class: "kpi-meta", text: "Check logs before retrying" })),
                el("div", { class: "kpi-card" }, el("span", { class: "kpi-label", text: "Pending / In Progress" }), el("div", { class: "kpi-value text-warning", text: String(s.pending + s.building + s.testing + s.deploying) }), el("span", { class: "kpi-meta", text: "Active queue" }))
            ));

            // Filters + table card
            const searchInput = el("input", { class: "input", type: "search", placeholder: "Search version, commit, branch…", value: searchQuery });
            const envSelect = el("select", { class: "select" },
                ["all", "production", "staging", "development"].map(v => el("option", { value: v, selected: v === envFilter, text: v === "all" ? "All environments" : v }))
            );
            const statusSelect = el("select", { class: "select" },
                ["all", "pending", "building", "testing", "deploying", "successful", "failed", "cancelled"].map(v => el("option", { value: v, selected: v === statusFilter, text: v === "all" ? "All statuses" : v }))
            );

            searchInput.addEventListener("input", () => { searchQuery = searchInput.value; });
            searchInput.addEventListener("keydown", e => { if (e.key === "Enter") load(); });
            envSelect.addEventListener("change", () => { envFilter = envSelect.value; load(); });
            statusSelect.addEventListener("change", () => { statusFilter = statusSelect.value; load(); });

            const card = el("div", { class: "card" },
                el("div", { class: "filter-bar" },
                    searchInput,
                    envSelect,
                    statusSelect,
                    el("button", { class: "btn btn-secondary btn-sm", type: "button", on: { click: load } }, iconSvg("refresh", 14), "Filter")
                ),
                data.items.length
                    ? el("div", { class: "table-wrap" },
                        el("table", { class: "data-table" },
                            el("thead", {}, el("tr", {},
                                el("th", { text: "Version" }),
                                el("th", { text: "Build" }),
                                el("th", { text: "Environment" }),
                                el("th", { text: "Commit / Branch" }),
                                el("th", { text: "Status" }),
                                el("th", { text: "Timestamp" }),
                                el("th", { text: "Duration" }),
                                el("th", { text: "Logs" })
                            )),
                            el("tbody", {},
                                data.items.map(dep => el("tr", {},
                                    el("td", { class: "cell-strong mono" }, dep.version, " ", dep.isDemo ? badge("Demo", "warning") : null),
                                    el("td", { class: "mono", text: dep.buildNumber ? `#${dep.buildNumber}` : "—" }),
                                    el("td", {}, badge(dep.environment, dep.environment === "production" ? "primary" : "neutral")),
                                    el("td", { class: "mono", text: `${dep.commitId || "—"} (${dep.branch || "main"})` }),
                                    el("td", {}, badge(dep.status, statusVariant(dep.status))),
                                    el("td", { text: formatDateTime(dep.startedAt) }),
                                    el("td", { text: dep.durationSeconds ? `${dep.durationSeconds}s` : "—" }),
                                    el("td", {},
                                        el("button", { class: "btn btn-secondary btn-sm", type: "button", on: { click: () => showDeploymentLogsModal(dep) } }, "View Logs")
                                    )
                                ))
                            )
                        )
                    )
                    : emptyState({ icon: "deployments", title: "No matching deployments", description: "Adjust filters or start a deployment request." })
            );

            container.appendChild(card);
        } catch (err) {
            clear(container);
            container.appendChild(errorState(err.message, load));
        }
    }

    await load();
}
