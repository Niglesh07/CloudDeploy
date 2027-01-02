"use strict";

const { sendError } = require("../utils/response");
const { cleanString, isValidDateString } = require("../utils/sanitize");

const VALID_PRIORITIES = ["low", "medium", "high", "critical"];
const VALID_CATEGORIES = ["general", "deployment", "cicd", "infrastructure", "security", "monitoring", "testing"];
const VALID_ENVIRONMENTS = ["development", "staging", "production"];

function ensureObjectBody(req, res) {
    if (!req.body || typeof req.body !== "object" || Array.isArray(req.body)) {
        sendError(res, 400, "Request body must be a valid JSON object", "INVALID_BODY");
        return false;
    }
    return true;
}

function validateCreateTask(req, res, next) {
    if (!ensureObjectBody(req, res)) return;

    const title = cleanString(req.body.title, 200);
    if (!title) {
        return sendError(res, 400, "Task title is required", "VALIDATION_ERROR");
    }

    const description = cleanString(req.body.description || "", 1000);
    const priority = req.body.priority ? String(req.body.priority).toLowerCase() : "medium";
    const category = req.body.category ? String(req.body.category).toLowerCase() : "general";
    const dueDate = req.body.dueDate === undefined ? null : req.body.dueDate;

    if (!VALID_PRIORITIES.includes(priority)) {
        return sendError(res, 400, `Invalid priority. Use one of: ${VALID_PRIORITIES.join(", ")}`, "VALIDATION_ERROR");
    }
    if (!VALID_CATEGORIES.includes(category)) {
        return sendError(res, 400, `Invalid category. Use one of: ${VALID_CATEGORIES.join(", ")}`, "VALIDATION_ERROR");
    }
    if (!isValidDateString(dueDate)) {
        return sendError(res, 400, "Invalid dueDate. Use YYYY-MM-DD or ISO-8601 format.", "VALIDATION_ERROR");
    }

    req.validated = {
        title,
        description,
        priority,
        category,
        dueDate: dueDate || null
    };
    return next();
}

function validateUpdateTask(req, res, next) {
    if (!ensureObjectBody(req, res)) return;

    const patch = {};
    const keys = Object.keys(req.body);

    // Preserve original API contract error message if only `completed` is passed with bad type
    if (keys.length === 1 && keys[0] === "completed" && typeof req.body.completed !== "boolean") {
        return sendError(res, 400, "Completed must be true or false", "VALIDATION_ERROR");
    }

    if (req.body.completed !== undefined) {
        if (typeof req.body.completed !== "boolean") {
            return sendError(res, 400, "Completed must be true or false", "VALIDATION_ERROR");
        }
        patch.completed = req.body.completed;
    }

    if (req.body.title !== undefined) {
        const title = cleanString(req.body.title, 200);
        if (!title) {
            return sendError(res, 400, "Task title cannot be empty", "VALIDATION_ERROR");
        }
        patch.title = title;
    }

    if (req.body.description !== undefined) {
        patch.description = cleanString(String(req.body.description), 1000);
    }

    if (req.body.priority !== undefined) {
        const priority = String(req.body.priority).toLowerCase();
        if (!VALID_PRIORITIES.includes(priority)) {
            return sendError(res, 400, `Invalid priority. Use one of: ${VALID_PRIORITIES.join(", ")}`, "VALIDATION_ERROR");
        }
        patch.priority = priority;
    }

    if (req.body.category !== undefined) {
        const category = String(req.body.category).toLowerCase();
        if (!VALID_CATEGORIES.includes(category)) {
            return sendError(res, 400, `Invalid category. Use one of: ${VALID_CATEGORIES.join(", ")}`, "VALIDATION_ERROR");
        }
        patch.category = category;
    }

    if (req.body.dueDate !== undefined) {
        if (!isValidDateString(req.body.dueDate)) {
            return sendError(res, 400, "Invalid dueDate. Use YYYY-MM-DD or ISO-8601 format.", "VALIDATION_ERROR");
        }
        patch.dueDate = req.body.dueDate || null;
    }

    if (Object.keys(patch).length === 0) {
        return sendError(res, 400, "Completed must be true or false", "VALIDATION_ERROR");
    }

    req.validated = patch;
    return next();
}

function validateTriggerDeployment(req, res, next) {
    if (!ensureObjectBody(req, res)) return;

    const version = cleanString(req.body.version || "", 64);
    const environment = req.body.environment ? String(req.body.environment).toLowerCase() : "staging";
    const branch = cleanString(req.body.branch || "main", 100);
    const commitId = cleanString(req.body.commitId || "", 40);
    const notes = cleanString(req.body.notes || "", 500);

    if (!VALID_ENVIRONMENTS.includes(environment)) {
        return sendError(res, 400, `Invalid environment. Use one of: ${VALID_ENVIRONMENTS.join(", ")}`, "VALIDATION_ERROR");
    }
    if (commitId && !/^[a-fA-F0-9]{7,40}$/.test(commitId)) {
        return sendError(res, 400, "commitId must be a 7-40 character hexadecimal Git SHA", "VALIDATION_ERROR");
    }
    if (version && !/^[a-zA-Z0-9._-]+$/.test(version)) {
        return sendError(res, 400, "version contains invalid characters", "VALIDATION_ERROR");
    }
    if (!/^[a-zA-Z0-9._/-]+$/.test(branch)) {
        return sendError(res, 400, "branch contains invalid characters", "VALIDATION_ERROR");
    }

    req.validated = {
        version: version || undefined,
        environment,
        branch,
        commitId: commitId || undefined,
        notes
    };
    return next();
}

module.exports = {
    VALID_PRIORITIES,
    VALID_CATEGORIES,
    VALID_ENVIRONMENTS,
    validateCreateTask,
    validateUpdateTask,
    validateTriggerDeployment
};
