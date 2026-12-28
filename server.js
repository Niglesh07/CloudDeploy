
const express = require("express");
const { randomUUID } = require("crypto");

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(express.json());
app.use(express.static("public"));

// Temporary task storage
let tasks = [];

// 1. Health Check API
app.get("/health", (req, res) => {
    res.status(200).json({
        status: "UP",
        message: "CloudDeploy application is running"
    });
});

// 2. Get all tasks
app.get("/api/tasks", (req, res) => {
    res.json(tasks);
});

// 3. Create a task
app.post("/api/tasks", (req, res) => {
    const { title } = req.body;

    if (!title || !title.trim()) {
        return res.status(400).json({
            message: "Task title is required"
        });
    }

    const task = {
        id: randomUUID(),
        title: title.trim(),
        completed: false
    };

    tasks.push(task);

    res.status(201).json(task);
});

// 4. Update a task
app.put("/api/tasks/:id", (req, res) => {
    const task = tasks.find(t => t.id === req.params.id);

    if (!task) {
        return res.status(404).json({
            message: "Task not found"
        });
    }

    if (typeof req.body.completed !== "boolean") {
        return res.status(400).json({
            message: "Completed must be true or false"
        });
    }

    task.completed = req.body.completed;

    res.json(task);
});

// 5. Delete a task
app.delete("/api/tasks/:id", (req, res) => {
    const index = tasks.findIndex(
        t => t.id === req.params.id
    );

    if (index === -1) {
        return res.status(404).json({
            message: "Task not found"
        });
    }

    tasks.splice(index, 1);

    res.json({
        message: "Task deleted successfully"
    });
});

// Start server
app.listen(PORT, "0.0.0.0", () => {
    console.log(`CloudDeploy running on port ${PORT}`);
});
