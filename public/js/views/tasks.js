import { api } from "../api.js";
import { iconSvg } from "../icons.js";
import {
    el, clear, badge, loadingState, errorState, emptyState,
    openModal, closeModal, confirmDialog, toast, pageHeader
} from "../ui.js";

const PRIORITIES = ["low", "medium", "high", "critical"];
const CATEGORIES = ["general", "deployment", "cicd", "infrastructure", "security", "monitoring", "testing"];

function priorityVariant(p) {
    if (p === "critical") return "error";
    if (p === "high") return "warning";
    if (p === "medium") return "info";
    return "neutral";
}

function openTaskModal({ task = null, onSaved }) {
    const isEdit = Boolean(task);
    const titleInput = el("input", { class: "input", placeholder: "e.g. Harden EC2 security group rules", value: task?.title || "" });
    const descInput = el("textarea", { class: "textarea", placeholder: "Optional details or acceptance criteria", value: task?.description || "" });
    if (task?.description) descInput.value = task.description;
    const prioritySelect = el("select", { class: "select" },
        PRIORITIES.map(p => el("option", { value: p, selected: (task?.priority || "medium") === p, text: p }))
    );
    const categorySelect = el("select", { class: "select" },
        CATEGORIES.map(c => el("option", { value: c, selected: (task?.category || "general") === c, text: c }))
    );
    const dueInput = el("input", { class: "input", type: "date", value: task?.dueDate ? task.dueDate.slice(0, 10) : "" });

    openModal({
        title: isEdit ? "Edit Task" : "Create Task",
        body: el("div", {},
            el("div", { class: "form-field" }, el("label", { class: "form-label", text: "Title *" }), titleInput),
            el("div", { class: "form-field" }, el("label", { class: "form-label", text: "Description" }), descInput),
            el("div", { class: "form-grid" },
                el("div", { class: "form-field" }, el("label", { class: "form-label", text: "Priority" }), prioritySelect),
                el("div", { class: "form-field" }, el("label", { class: "form-label", text: "Category" }), categorySelect)
            ),
            el("div", { class: "form-field" }, el("label", { class: "form-label", text: "Due Date" }), dueInput)
        ),
        footer: [
            el("button", { class: "btn btn-secondary", type: "button", on: { click: closeModal }, text: "Cancel" }),
            el("button", {
                class: "btn btn-primary",
                type: "button",
                on: {
                    click: async () => {
                        const title = titleInput.value.trim();
                        if (!title) {
                            toast("Task title is required.", "warning");
                            return;
                        }
                        const payload = {
                            title,
                            description: descInput.value.trim(),
                            priority: prioritySelect.value,
                            category: categorySelect.value,
                            dueDate: dueInput.value || null
                        };
                        try {
                            if (isEdit) {
                                await api.updateTask(task.id, payload);
                                toast("Task updated.", "success");
                            } else {
                                await api.createTask(payload);
                                toast("Task created.", "success");
                            }
                            closeModal();
                            onSaved();
                        } catch (err) {
                            toast(err.message, "error");
                        }
                    }
                },
                text: isEdit ? "Save Changes" : "Create Task"
            })
        ]
    });
}

export async function renderTasks(container, ctx) {
    let search = ctx.globalSearch || "";
    let status = "all";
    let priority = "all";
    let category = "all";
    let sort = "newest";

    async function load() {
        clear(container);
        container.appendChild(loadingState("Loading tasks…"));

        try {
            const [tasks, statsRes] = await Promise.all([
                api.getTasks({ search, status, priority, category, sort }),
                api.getTaskStats()
            ]);
            const stats = statsRes.data;

            clear(container);
            container.appendChild(pageHeader({
                title: "Task Management",
                subtitle: "Enhanced DevOps task tracker backed by the CloudDeploy REST API (/api/tasks)",
                actions: [
                    el("button", { class: "btn btn-primary btn-sm", type: "button", on: { click: () => openTaskModal({ onSaved: load }) } }, iconSvg("plus", 14), "Add Task")
                ]
            }));

            // Progress Stats
            container.appendChild(el("div", { class: "grid-kpi" },
                el("div", { class: "kpi-card" }, el("span", { class: "kpi-label", text: "Total Tasks" }), el("div", { class: "kpi-value", text: String(stats.total) }), el("span", { class: "kpi-meta", text: "All tracked items" })),
                el("div", { class: "kpi-card" }, el("span", { class: "kpi-label", text: "Completed" }), el("div", { class: "kpi-value text-success", text: String(stats.completed) }), el("span", { class: "kpi-meta", text: `${stats.completionRate}% done` })),
                el("div", { class: "kpi-card" }, el("span", { class: "kpi-label", text: "Pending" }), el("div", { class: "kpi-value text-warning", text: String(stats.pending) }), el("span", { class: "kpi-meta", text: "Remaining tasks" })),
                el("div", { class: "kpi-card" }, el("span", { class: "kpi-label", text: "Overdue" }), el("div", { class: `kpi-value ${stats.overdue > 0 ? "text-error" : ""}`, text: String(stats.overdue) }), el("span", { class: "kpi-meta", text: "Past due date" }))
            ));

            container.appendChild(el("div", { class: "card mb-16", style: "padding:14px 18px;" },
                el("div", { class: "flex-between mb-12" },
                    el("span", { class: "cell-strong", style: "font-size:13px;", text: "Overall Progress" }),
                    el("span", { class: "mono text-muted", style: "font-size:12px;", text: `${stats.completed}/${stats.total} (${stats.completionRate}%)` })
                ),
                el("div", { class: "progress-track" },
                    el("div", { class: "progress-fill success", style: `width:${stats.completionRate}%` })
                )
            ));

            // Quick add + filter bar
            const quickTitle = el("input", { class: "input", style: "flex:1;min-width:220px;", placeholder: "Quick add a new task and press Enter…" });
            async function handleQuickAdd() {
                const title = quickTitle.value.trim();
                if (!title) return;
                try {
                    await api.createTask({ title });
                    toast("Task added.", "success");
                    load();
                } catch (err) {
                    toast(err.message, "error");
                }
            }
            quickTitle.addEventListener("keydown", e => { if (e.key === "Enter") handleQuickAdd(); });

            const searchInput = el("input", { class: "input", type: "search", placeholder: "Search tasks…", value: search });
            const statusSelect = el("select", { class: "select" },
                [["all", "All status"], ["pending", "Pending"], ["completed", "Completed"]].map(([v, l]) => el("option", { value: v, selected: v === status, text: l }))
            );
            const prioritySelect = el("select", { class: "select" },
                ["all", ...PRIORITIES].map(v => el("option", { value: v, selected: v === priority, text: v === "all" ? "All priorities" : v }))
            );
            const categorySelect = el("select", { class: "select" },
                ["all", ...CATEGORIES].map(v => el("option", { value: v, selected: v === category, text: v === "all" ? "All categories" : v }))
            );
            const sortSelect = el("select", { class: "select" }, [
                ["newest", "Sort: Newest"],
                ["oldest", "Sort: Oldest"],
                ["priority", "Sort: Priority"],
                ["dueDate", "Sort: Due Date"],
                ["title", "Sort: Title"]
            ].map(([v, l]) => el("option", { value: v, selected: v === sort, text: l })));

            searchInput.addEventListener("keydown", e => { if (e.key === "Enter") { search = searchInput.value; load(); } });
            statusSelect.addEventListener("change", () => { status = statusSelect.value; load(); });
            prioritySelect.addEventListener("change", () => { priority = prioritySelect.value; load(); });
            categorySelect.addEventListener("change", () => { category = categorySelect.value; load(); });
            sortSelect.addEventListener("change", () => { sort = sortSelect.value; load(); });

            const card = el("div", { class: "card" },
                el("div", { class: "flex-row mb-16" },
                    quickTitle,
                    el("button", { class: "btn btn-primary btn-sm", type: "button", on: { click: handleQuickAdd } }, iconSvg("plus", 14), "Quick Add")
                ),
                el("div", { class: "filter-bar" },
                    searchInput,
                    statusSelect,
                    prioritySelect,
                    categorySelect,
                    sortSelect,
                    el("button", { class: "btn btn-secondary btn-sm", type: "button", on: { click: () => { search = searchInput.value; load(); } } }, "Apply")
                )
            );

            if (!tasks.length) {
                card.appendChild(emptyState({
                    icon: "tasks",
                    title: "No tasks yet",
                    description: "Create your first DevOps task using Quick Add or the Add Task button.",
                    action: el("button", { class: "btn btn-primary btn-sm", type: "button", on: { click: () => openTaskModal({ onSaved: load }) } }, iconSvg("plus", 14), "Create Task")
                }));
            } else {
                const today = new Date().toISOString().slice(0, 10);
                tasks.forEach(task => {
                    const isOverdue = !task.completed && task.dueDate && task.dueDate < today;
                    const checkbox = el("input", { class: "task-check", type: "checkbox", checked: task.completed, "aria-label": `Mark ${task.title} complete` });
                    checkbox.addEventListener("change", async () => {
                        try {
                            await api.updateTask(task.id, { completed: checkbox.checked });
                            toast(checkbox.checked ? "Task completed." : "Task reopened.", "success", 2200);
                            load();
                        } catch (err) {
                            toast(err.message, "error");
                        }
                    });

                    card.appendChild(el("div", { class: `task-item ${task.completed ? "completed" : ""}` },
                        checkbox,
                        el("div", { class: "task-body" },
                            el("div", { class: "task-title", text: task.title }),
                            task.description ? el("div", { class: "task-desc", text: task.description }) : null,
                            el("div", { class: "task-tags" },
                                badge(task.priority, priorityVariant(task.priority)),
                                badge(task.category, "neutral"),
                                task.dueDate ? badge(`Due ${task.dueDate.slice(0, 10)}`, isOverdue ? "error" : "info") : null,
                                task.completed ? badge("completed", "success") : null
                            )
                        ),
                        el("div", { class: "task-actions" },
                            el("button", {
                                class: "btn btn-secondary btn-sm",
                                type: "button",
                                on: {
                                    click: async () => {
                                        try {
                                            await api.updateTask(task.id, { completed: !task.completed });
                                            toast(!task.completed ? "Task completed." : "Completion undone.", "success", 2200);
                                            load();
                                        } catch (err) {
                                            toast(err.message, "error");
                                        }
                                    }
                                },
                                text: task.completed ? "Undo" : "Complete"
                            }),
                            el("button", { class: "btn btn-secondary btn-sm", type: "button", title: "Edit task", on: { click: () => openTaskModal({ task, onSaved: load }) } }, iconSvg("edit", 13)),
                            el("button", {
                                class: "btn btn-danger btn-sm",
                                type: "button",
                                title: "Delete task",
                                on: {
                                    click: () => confirmDialog({
                                        title: "Delete task",
                                        message: `Permanently delete "${task.title}"?`,
                                        confirmLabel: "Delete",
                                        danger: true,
                                        onConfirm: async () => {
                                            try {
                                                await api.deleteTask(task.id);
                                                toast("Task deleted.", "info");
                                                load();
                                            } catch (err) {
                                                toast(err.message, "error");
                                            }
                                        }
                                    })
                                }
                            }, iconSvg("trash", 13))
                        )
                    ));
                });
            }

            container.appendChild(card);
        } catch (err) {
            clear(container);
            container.appendChild(errorState(err.message, load));
        }
    }

    await load();
}
