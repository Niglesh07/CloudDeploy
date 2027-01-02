import { api } from "../api.js";
import { iconSvg } from "../icons.js";
import {
    el, clear, badge, statusVariant, loadingState, errorState,
    emptyState, toast, pageHeader, formatRelativeTime
} from "../ui.js";

export async function renderActivity(container, ctx) {
    let tab = "notifications";
    let category = "all";

    async function load() {
        clear(container);
        container.appendChild(loadingState("Loading activity feed & notifications…"));

        try {
            const [notifRes, activityRes] = await Promise.all([
                api.getNotifications({ category }),
                api.getActivity({ category: category === "all" ? "all" : category, limit: 80 })
            ]);
            const notifs = notifRes.data;
            const activity = activityRes.data;
            ctx.updateHeaderStatus(null, notifs.unreadCount);

            clear(container);
            container.appendChild(pageHeader({
                title: "Activity & Notifications",
                subtitle: "Audit events, deployment alerts, and read/unread notification center",
                actions: [
                    el("button", {
                        class: "btn btn-secondary btn-sm",
                        type: "button",
                        disabled: notifs.unreadCount === 0,
                        on: {
                            click: async () => {
                                await api.markAllNotificationsRead();
                                toast("All notifications marked as read.", "success");
                                load();
                            }
                        },
                        text: `Mark all read (${notifs.unreadCount})`
                    })
                ]
            }));

            const tabs = el("div", { class: "tabs" },
                el("button", { class: `tab-btn ${tab === "notifications" ? "active" : ""}`, type: "button", on: { click: () => { tab = "notifications"; load(); } }, text: `Notifications (${notifs.total})` }),
                el("button", { class: `tab-btn ${tab === "activity" ? "active" : ""}`, type: "button", on: { click: () => { tab = "activity"; load(); } }, text: `Activity Feed (${activity.length})` })
            );

            const catSelect = el("select", { class: "select", style: "width:auto;" }, [
                ["all", "All categories"],
                ["deployment", "Deployment"],
                ["cicd", "CI/CD"],
                ["infrastructure", "Infrastructure"],
                ["application", "Application"],
                ["security", "Security"],
                ["task", "Tasks"]
            ].map(([v, l]) => el("option", { value: v, selected: v === category, text: l })));
            catSelect.addEventListener("change", () => { category = catSelect.value; load(); });

            container.appendChild(el("div", { class: "flex-between mb-16" }, tabs, catSelect));

            const card = el("div", { class: "card" });

            if (tab === "notifications") {
                if (!notifs.items.length) {
                    card.appendChild(emptyState({ icon: "activity", title: "No notifications", description: "You are all caught up." }));
                } else {
                    const list = el("div", { class: "list-stack" },
                        notifs.items.map(n => el("div", { class: "list-item" },
                            el("div", { class: "list-item-main" },
                                el("div", { class: "flex-row" },
                                    el("span", { class: "list-item-title", style: n.read ? "opacity:0.7" : "font-weight:700", text: n.title }),
                                    !n.read ? badge("Unread", "primary") : null,
                                    badge(n.category, "neutral"),
                                    badge(n.severity, statusVariant(n.severity))
                                ),
                                el("div", { class: "list-item-meta", text: `${n.message} • ${formatRelativeTime(n.createdAt)}` })
                            ),
                            !n.read ? el("button", {
                                class: "btn btn-secondary btn-sm",
                                type: "button",
                                on: {
                                    click: async () => {
                                        await api.markNotificationRead(n.id);
                                        load();
                                    }
                                }
                            }, iconSvg("check", 13), "Read") : null
                        ))
                    );
                    card.appendChild(list);
                }
            } else {
                if (!activity.length) {
                    card.appendChild(emptyState({ icon: "clock", title: "No activity recorded", description: "Actions such as task updates, deployments, and Docker operations appear here." }));
                } else {
                    card.appendChild(el("div", { class: "list-stack" },
                        activity.map(a => el("div", { class: "list-item" },
                            el("div", { class: "list-item-main" },
                                el("div", { class: "list-item-title", text: `${a.action}${a.target ? ` — ${a.target}` : ""}` }),
                                el("div", { class: "list-item-meta", text: `Actor: ${a.actor} • ${a.category} • ${formatRelativeTime(a.createdAt)}` })
                            ),
                            badge(a.severity, statusVariant(a.severity))
                        ))
                    ));
                }
            }

            container.appendChild(card);
        } catch (err) {
            clear(container);
            container.appendChild(errorState(err.message, load));
        }
    }

    await load();
}
