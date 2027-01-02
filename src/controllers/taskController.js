"use strict";

const taskService = require("../services/taskService");
const { sendSuccess } = require("../utils/response");

function listTasks(req, res) {
    // Preserve legacy contract: returns a plain JSON array of tasks
    const tasks = taskService.listTasks(req.query);
    res.json(tasks);
}

function getTaskStats(req, res) {
    return sendSuccess(res, taskService.getTaskStats());
}

function createTask(req, res) {
    const task = taskService.createTask(req.validated);
    // Preserve legacy contract: HTTP 201 returning created task object directly
    res.status(201).json(task);
}

function updateTask(req, res, next) {
    try {
        const task = taskService.updateTask(req.params.id, req.validated);
        // Preserve legacy contract: returning updated task object directly
        res.json(task);
    } catch (err) {
        next(err);
    }
}

function deleteTask(req, res, next) {
    try {
        const result = taskService.deleteTask(req.params.id);
        res.json(result);
    } catch (err) {
        next(err);
    }
}

module.exports = {
    listTasks,
    getTaskStats,
    createTask,
    updateTask,
    deleteTask
};
