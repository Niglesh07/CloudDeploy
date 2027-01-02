"use strict";

const { randomUUID } = require("crypto");
const { store, DEFAULT_PROJECT } = require("../models/store");
const { AppError } = require("../utils/response");
const { logActivity, createNotification } = require("./activityService");

const PRIORITY_RANK = { critical: 4, high: 3, medium: 2, low: 1 };

function normalizeLegacyTask(task) {
    return {
        id: task.id,
        title: task.title,
        completed: Boolean(task.completed),
        description: task.description || "",
        priority: task.priority || "medium",
        category: task.category || "general",
        dueDate: task.dueDate || null,
        projectId: task.projectId || DEFAULT_PROJECT.id,
        createdAt: task.createdAt || new Date().toISOString(),
        updatedAt: task.updatedAt || new Date().toISOString()
    };
}

function listTasks(query = {}) {
    let tasks = store.getTasks().map(normalizeLegacyTask);

    if (query.search) {
        const q = String(query.search).toLowerCase().trim();
        tasks = tasks.filter(t =>
            t.title.toLowerCase().includes(q) ||
            t.description.toLowerCase().includes(q) ||
            t.category.toLowerCase().includes(q)
        );
    }

    if (query.status === "completed") {
        tasks = tasks.filter(t => t.completed);
    } else if (query.status === "pending" || query.status === "active") {
        tasks = tasks.filter(t => !t.completed);
    }

    if (query.priority && query.priority !== "all") {
        tasks = tasks.filter(t => t.priority === String(query.priority).toLowerCase());
    }

    if (query.category && query.category !== "all") {
        tasks = tasks.filter(t => t.category === String(query.category).toLowerCase());
    }

    switch (query.sort) {
        case "priority":
            tasks.sort((a, b) => (PRIORITY_RANK[b.priority] || 0) - (PRIORITY_RANK[a.priority] || 0));
            break;
        case "dueDate":
            tasks.sort((a, b) => {
                if (!a.dueDate && !b.dueDate) return 0;
                if (!a.dueDate) return 1;
                if (!b.dueDate) return -1;
                return a.dueDate.localeCompare(b.dueDate);
            });
            break;
        case "title":
            tasks.sort((a, b) => a.title.localeCompare(b.title));
            break;
        case "oldest":
            tasks.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
            break;
        default:
            tasks.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
            break;
    }

    return tasks;
}

function getTaskStats() {
    const tasks = store.getTasks().map(normalizeLegacyTask);
    const total = tasks.length;
    const completed = tasks.filter(t => t.completed).length;
    const pending = total - completed;
    const nowIsoDate = new Date().toISOString().slice(0, 10);
    const overdue = tasks.filter(t => !t.completed && t.dueDate && t.dueDate < nowIsoDate).length;

    const byPriority = { low: 0, medium: 0, high: 0, critical: 0 };
    const byCategory = {};
    for (const t of tasks) {
        byPriority[t.priority] = (byPriority[t.priority] || 0) + 1;
        byCategory[t.category] = (byCategory[t.category] || 0) + 1;
    }

    return {
        total,
        completed,
        pending,
        overdue,
        completionRate: total > 0 ? Math.round((completed / total) * 100) : 0,
        byPriority,
        byCategory
    };
}

function createTask(payload) {
    const now = new Date().toISOString();
    const task = {
        id: randomUUID(),
        title: payload.title,
        completed: false,
        description: payload.description || "",
        priority: payload.priority || "medium",
        category: payload.category || "general",
        dueDate: payload.dueDate || null,
        projectId: DEFAULT_PROJECT.id,
        createdAt: now,
        updatedAt: now
    };

    const tasks = [...store.getTasks(), task];
    store.setTasks(tasks);

    logActivity({
        category: "task",
        action: "Created task",
        target: task.title,
        severity: "info",
        details: { taskId: task.id, priority: task.priority, category: task.category }
    });

    return task;
}

function updateTask(id, patch) {
    const tasks = [...store.getTasks()];
    const index = tasks.findIndex(t => t.id === id);
    if (index === -1) {
        throw new AppError(404, "Task not found", "TASK_NOT_FOUND");
    }

    const previous = normalizeLegacyTask(tasks[index]);
    const updated = {
        ...previous,
        ...patch,
        updatedAt: new Date().toISOString()
    };

    tasks[index] = updated;
    store.setTasks(tasks);

    const statusChanged = patch.completed !== undefined && patch.completed !== previous.completed;
    logActivity({
        category: "task",
        action: statusChanged ? (updated.completed ? "Completed task" : "Reopened task") : "Updated task",
        target: updated.title,
        severity: statusChanged && updated.completed ? "success" : "info",
        details: { taskId: updated.id }
    });

    if (statusChanged && updated.completed && updated.priority === "critical") {
        createNotification({
            category: "application",
            severity: "success",
            title: "Critical task completed",
            message: `Task "${updated.title}" was marked completed.`,
            source: "tasks"
        });
    }

    return updated;
}

function deleteTask(id) {
    const tasks = [...store.getTasks()];
    const index = tasks.findIndex(t => t.id === id);
    if (index === -1) {
        throw new AppError(404, "Task not found", "TASK_NOT_FOUND");
    }

    const [removed] = tasks.splice(index, 1);
    store.setTasks(tasks);

    logActivity({
        category: "task",
        action: "Deleted task",
        target: removed.title,
        severity: "warning",
        details: { taskId: removed.id }
    });

    return { message: "Task deleted successfully" };
}

module.exports = {
    listTasks,
    getTaskStats,
    createTask,
    updateTask,
    deleteTask
};
