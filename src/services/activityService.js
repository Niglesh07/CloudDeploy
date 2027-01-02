"use strict";

const { randomUUID } = require("crypto");
const { store } = require("../models/store");
const { redactSecrets } = require("../utils/sanitize");

function logActivity({ actor = "system", category = "application", action, target = "", severity = "info", details = {} }) {
    const entry = {
        id: randomUUID(),
        actor,
        category,
        action: String(action || "event"),
        target: String(target || ""),
        severity,
        details: JSON.parse(redactSecrets(JSON.stringify(details || {}))),
        createdAt: new Date().toISOString()
    };
    return store.addActivity(entry);
}

function createNotification({ category = "application", severity = "info", title, message, source = "system" }) {
    const notif = {
        id: randomUUID(),
        category,
        severity,
        title: String(title || "Notification"),
        message: redactSecrets(String(message || "")),
        read: false,
        source,
        createdAt: new Date().toISOString()
    };
    return store.addNotification(notif);
}

function getActivityFeed({ category, limit = 50 } = {}) {
    let items = store.getActivityLogs();
    if (category && category !== "all") {
        items = items.filter(item => item.category === category);
    }
    const safeLimit = Math.min(Math.max(Number.parseInt(limit, 10) || 50, 1), 200);
    return items.slice(0, safeLimit);
}

function getNotifications({ category, unreadOnly = false } = {}) {
    let items = store.getNotifications();
    if (category && category !== "all") {
        items = items.filter(n => n.category === category);
    }
    if (unreadOnly) {
        items = items.filter(n => !n.read);
    }
    const unreadCount = store.getNotifications().filter(n => !n.read).length;
    return { items, unreadCount, total: store.getNotifications().length };
}

function markAsRead(id) {
    return store.markNotificationRead(id);
}

function markAllAsRead() {
    return store.markAllNotificationsRead();
}

module.exports = {
    logActivity,
    createNotification,
    getActivityFeed,
    getNotifications,
    markAsRead,
    markAllAsRead
};
