"use strict";

const express = require("express");
const taskController = require("../controllers/taskController");
const { validateCreateTask, validateUpdateTask } = require("../middleware/validation");

const router = express.Router();

// Legacy-compatible task routes
router.get("/", taskController.listTasks);
router.get("/stats", taskController.getTaskStats);
router.post("/", validateCreateTask, taskController.createTask);
router.put("/:id", validateUpdateTask, taskController.updateTask);
router.delete("/:id", taskController.deleteTask);

module.exports = router;
