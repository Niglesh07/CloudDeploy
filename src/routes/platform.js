"use strict";

const express = require("express");
const healthController = require("../controllers/healthController");
const overviewController = require("../controllers/overviewController");
const deploymentController = require("../controllers/deploymentController");
const infraController = require("../controllers/infraController");
const { requireAdmin } = require("../middleware/auth");
const { validateTriggerDeployment } = require("../middleware/validation");

const router = express.Router();

// Health details
router.get("/health/details", healthController.getHealthDetails);

// Dashboard overview & non-sensitive settings
router.get("/overview", overviewController.getOverview);
router.get("/settings", overviewController.getSettingsSummary);

// Deployments & CI/CD pipeline
router.get("/deployments", deploymentController.listDeployments);
router.get("/deployments/:id", deploymentController.getDeployment);
router.post(
    "/deployments/trigger",
    requireAdmin("triggering deployments"),
    validateTriggerDeployment,
    deploymentController.triggerDeployment
);
router.get("/pipeline", deploymentController.getPipeline);

// Docker (mutations fail-closed unless ADMIN_API_KEY + ALLOW_DOCKER_ACTIONS=true)
router.get("/docker/containers", infraController.listContainers);
router.get("/docker/containers/:id/inspect", infraController.inspectContainer);
router.get("/docker/containers/:id/logs", infraController.containerLogs);
router.post(
    "/docker/containers/:id/:action",
    requireAdmin("Docker container actions"),
    infraController.containerAction
);

// AWS EC2 & CloudWatch
router.get("/aws/overview", infraController.getAwsOverview);

// Logs & Investigation
router.get("/logs", infraController.getLogs);
router.get("/logs/download", requireAdmin("downloading logs"), infraController.downloadLogs);

// Activity & Notifications
router.get("/activity", infraController.getActivity);
router.get("/notifications", infraController.getNotifications);
router.post("/notifications/read-all", infraController.markAllNotificationsRead);
router.post("/notifications/:id/read", infraController.markNotificationRead);

module.exports = router;
