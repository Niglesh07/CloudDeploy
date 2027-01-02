"use strict";

const docker = require("../integrations/docker");
const aws = require("../integrations/aws");
const logService = require("../services/logService");
const activityService = require("../services/activityService");
const { sendSuccess, sendError } = require("../utils/response");
const { escapeCsvCell } = require("../utils/sanitize");

async function listContainers(req, res, next) {
    try {
        return sendSuccess(res, await docker.listContainers());
    } catch (err) {
        return next(err);
    }
}

async function inspectContainer(req, res, next) {
    try {
        return sendSuccess(res, await docker.inspectContainer(req.params.id));
    } catch (err) {
        return next(err);
    }
}

async function containerLogs(req, res, next) {
    try {
        return sendSuccess(res, await docker.getContainerLogs(req.params.id, req.query.tail));
    } catch (err) {
        return next(err);
    }
}

async function containerAction(req, res, next) {
    try {
        const result = await docker.performContainerAction(req.params.id, req.params.action);
        activityService.logActivity({
            actor: "admin",
            category: "infrastructure",
            action: `Docker ${req.params.action}`,
            target: req.params.id,
            severity: req.params.action === "stop" ? "warning" : "info",
            details: { executed: result.executed }
        });
        return sendSuccess(res, result);
    } catch (err) {
        return next(err);
    }
}

async function getAwsOverview(req, res, next) {
    try {
        return sendSuccess(res, await aws.getAwsOverview(req.query.range));
    } catch (err) {
        return next(err);
    }
}

async function getLogs(req, res, next) {
    try {
        return sendSuccess(res, await logService.queryLogs(req.query));
    } catch (err) {
        return next(err);
    }
}

async function downloadLogs(req, res, next) {
    try {
        const result = await logService.queryLogs({ ...req.query, limit: 500 });
        const header = ["timestamp", "level", "source", "component", "message"].join(",");
        const rows = result.items.map(e =>
            [e.timestamp, e.level, e.source, e.component, e.message].map(escapeCsvCell).join(",")
        );
        const csv = [header, ...rows].join("\n");
        res.setHeader("Content-Type", "text/csv; charset=utf-8");
        res.setHeader("Content-Disposition", 'attachment; filename="clouddeploy-logs.csv"');
        return res.status(200).send(csv);
    } catch (err) {
        return next(err);
    }
}

function getActivity(req, res) {
    return sendSuccess(res, activityService.getActivityFeed(req.query));
}

function getNotifications(req, res) {
    return sendSuccess(res, activityService.getNotifications({
        category: req.query.category,
        unreadOnly: req.query.unreadOnly === "true"
    }));
}

function markNotificationRead(req, res) {
    const updated = activityService.markAsRead(req.params.id);
    if (!updated) {
        return sendError(res, 404, "Notification not found", "NOT_FOUND");
    }
    return sendSuccess(res, updated);
}

function markAllNotificationsRead(req, res) {
    const updatedCount = activityService.markAllAsRead();
    return sendSuccess(res, { updatedCount });
}

module.exports = {
    listContainers,
    inspectContainer,
    containerLogs,
    containerAction,
    getAwsOverview,
    getLogs,
    downloadLogs,
    getActivity,
    getNotifications,
    markNotificationRead,
    markAllNotificationsRead
};
