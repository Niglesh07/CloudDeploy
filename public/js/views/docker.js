import { api } from "../api.js";
import { iconSvg } from "../icons.js";
import {
    el, clear, badge, banner, statusVariant, loadingState, errorState,
    emptyState, openModal, closeModal, confirmDialog, toast, pageHeader, formatRelativeTime
} from "../ui.js";

function formatPorts(ports = []) {
    if (!ports.length) return "—";
    return ports.map(p => (p.hostPort ? `${p.hostPort}:${p.containerPort}/${p.protocol}` : `${p.containerPort}/${p.protocol}`)).join(", ");
}

export async function renderDocker(container) {
    clear(container);
    container.appendChild(loadingState("Connecting to Docker Engine…"));

    async function load() {
        try {
            const res = await api.getContainers();
            const data = res.data;

            clear(container);
            container.appendChild(pageHeader({
                title: "Docker Management",
                subtitle: "Inspect containers, port mappings, logs, and guarded lifecycle controls",
                actions: [
                    badge(data.mode === "live" ? "Live Docker Engine" : "Demo Mode", statusVariant(data.mode)),
                    el("button", { class: "btn btn-secondary btn-sm", type: "button", on: { click: load } }, iconSvg("refresh", 14), "Refresh")
                ]
            }));

            if (data.mode !== "live") {
                container.appendChild(banner({
                    variant: "warning",
                    title: "Docker Engine Not Connected — Demo Layout Shown",
                    text: `${data.message} Mutating actions (start/stop/restart) are strictly blocked until connected and authorized with ADMIN_API_KEY + ALLOW_DOCKER_ACTIONS=true.`
                }));
            } else if (!data.actionsEnabled) {
                container.appendChild(banner({
                    variant: "info",
                    title: "Read-Only Docker Mode",
                    text: "Container listing, inspection, and logs are live. To enable start/stop/restart, set ALLOW_DOCKER_ACTIONS=true and ADMIN_API_KEY on the server."
                }));
            }

            async function handleInspect(c) {
                if (c.isDemo) {
                    toast("Live inspect is unavailable in demo mode. Connect Docker Engine first.", "warning");
                    return;
                }
                try {
                    const detail = await api.inspectContainer(c.id);
                    openModal({
                        title: `Inspect: ${c.name}`,
                        large: true,
                        body: el("pre", { class: "code-block", text: JSON.stringify(detail.data.container, null, 2) }),
                        footer: [el("button", { class: "btn btn-secondary", type: "button", on: { click: closeModal }, text: "Close" })]
                    });
                } catch (err) {
                    toast(err.message, "error");
                }
            }

            async function handleLogs(c) {
                if (c.isDemo) {
                    toast("Live container logs require a connected Docker Engine.", "warning");
                    return;
                }
                try {
                    const logsRes = await api.getContainerLogs(c.id, 150);
                    openModal({
                        title: `Logs: ${c.name}`,
                        large: true,
                        body: el("pre", { class: "code-block", text: logsRes.data.lines.join("\n") || "No logs returned." }),
                        footer: [el("button", { class: "btn btn-secondary", type: "button", on: { click: closeModal }, text: "Close" })]
                    });
                } catch (err) {
                    toast(err.message, "error");
                }
            }

            function handleAction(c, action) {
                if (c.isDemo) {
                    toast(`Cannot ${action} demo container "${c.name}". Docker Engine is not connected.`, "warning");
                    return;
                }
                confirmDialog({
                    title: `${action.charAt(0).toUpperCase() + action.slice(1)} container`,
                    message: `Execute real Docker "${action}" on container "${c.name}" (${c.id})?`,
                    confirmLabel: action.charAt(0).toUpperCase() + action.slice(1),
                    danger: action === "stop",
                    onConfirm: async () => {
                        try {
                            const out = await api.containerAction(c.id, action);
                            toast(out.data.message, "success");
                            load();
                        } catch (err) {
                            toast(err.message, "error", 5200);
                        }
                    }
                });
            }

            const card = el("div", { class: "card" },
                data.containers.length
                    ? el("div", { class: "table-wrap" },
                        el("table", { class: "data-table" },
                            el("thead", {}, el("tr", {},
                                el("th", { text: "Container" }),
                                el("th", { text: "ID" }),
                                el("th", { text: "Image" }),
                                el("th", { text: "Status" }),
                                el("th", { text: "Ports" }),
                                el("th", { text: "Created" }),
                                el("th", { text: "Actions" })
                            )),
                            el("tbody", {},
                                data.containers.map(c => el("tr", {},
                                    el("td", { class: "cell-strong" }, c.name, " ", c.isDemo ? badge("Demo", "warning") : null),
                                    el("td", { class: "mono", text: c.id }),
                                    el("td", { class: "mono", text: c.image }),
                                    el("td", {}, badge(c.status, statusVariant(c.status))),
                                    el("td", { class: "mono", text: formatPorts(c.ports) }),
                                    el("td", { text: formatRelativeTime(c.created) }),
                                    el("td", {},
                                        el("div", { class: "flex-row" },
                                            el("button", { class: "btn btn-secondary btn-sm", type: "button", title: "Inspect", on: { click: () => handleInspect(c) }, text: "Inspect" }),
                                            el("button", { class: "btn btn-secondary btn-sm", type: "button", title: "Logs", on: { click: () => handleLogs(c) }, text: "Logs" }),
                                            el("button", { class: "btn btn-secondary btn-sm", type: "button", disabled: c.isDemo, on: { click: () => handleAction(c, "start") }, text: "Start" }),
                                            el("button", { class: "btn btn-secondary btn-sm", type: "button", disabled: c.isDemo, on: { click: () => handleAction(c, "restart") }, text: "Restart" }),
                                            el("button", { class: "btn btn-danger btn-sm", type: "button", disabled: c.isDemo, on: { click: () => handleAction(c, "stop") }, text: "Stop" })
                                        )
                                    )
                                ))
                            )
                        )
                    )
                    : emptyState({ icon: "docker", title: "No Docker containers found", description: "Start a container or check Docker Engine connectivity." })
            );

            container.appendChild(card);
        } catch (err) {
            clear(container);
            container.appendChild(errorState(err.message, load));
        }
    }

    await load();
}
