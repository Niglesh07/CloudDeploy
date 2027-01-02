"use strict";

const os = require("os");
const config = require("../config/env");
const healthService = require("../services/healthService");
const taskService = require("../services/taskService");
const deploymentService = require("../services/deploymentService");
const pipelineService = require("../services/pipelineService");
const activityService = require("../services/activityService");
const docker = require("../integrations/docker");
const aws = require("../integrations/aws");
const jenkins = require("../integrations/jenkins");
const nginx = require("../integrations/nginx");
const { getDatabaseStatus } = require("../config/database");
const { store } = require("../models/store");
const { sendSuccess } = require("../utils/response");

async function getOverview(req, res, next) {
    try {
        const [dockerStatus, pipeline, healthDetails] = await Promise.all([
            docker.getContainerStatus(),
            pipelineService.getPipelineOverview(),
            healthService.getDetailedHealth()
        ]);

        const deploymentStats = deploymentService.getDeploymentStats();
        const recentDeployments = deploymentService.listDeployments().items.slice(0, 5);
        const taskStats = taskService.getTaskStats();
        const activity = activityService.getActivityFeed({ limit: 8 });
        const notifications = activityService.getNotifications({ unreadOnly: false });
        const awsSummary = aws.getAwsStatusSummary();
        const jenkinsStatus = await jenkins.getJenkinsStatus();

        // Build honest deployment activity chart buckets (last 7 days)
        const now = new Date();
        const activitySeries = [];
        for (let i = 6; i >= 0; i -= 1) {
            const d = new Date(now);
            d.setDate(now.getDate() - i);
            const dateKey = d.toISOString().slice(0, 10);
            const label = d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
            const dayDeps = store.getDeployments().filter(dep => String(dep.startedAt || "").startsWith(dateKey));
            activitySeries.push({
                date: dateKey,
                label,
                successful: dayDeps.filter(x => x.status === "successful").length,
                failed: dayDeps.filter(x => x.status === "failed").length,
                pending: dayDeps.filter(x => ["pending", "building", "testing", "deploying"].includes(x.status)).length
            });
        }

        const alerts = notifications.items
            .filter(n => n.severity === "warning" || n.severity === "error")
            .slice(0, 5);

        return sendSuccess(res, {
            server: {
                status: "UP",
                environment: config.nodeEnv,
                uptimeSeconds: Math.floor(process.uptime()),
                memory: healthDetails.memory,
                cpu: healthDetails.cpu,
                hostname: os.hostname()
            },
            stats: {
                totalDeployments: deploymentStats.total,
                successfulDeployments: deploymentStats.successful,
                failedDeployments: deploymentStats.failed,
                demoDeployments: deploymentStats.demoCount,
                runningContainers: dockerStatus.runningCount,
                dockerMode: dockerStatus.mode,
                uptimeSeconds: Math.floor(process.uptime()),
                memoryUsedPercent: healthDetails.memory.systemUsedPercent,
                cpuLoad1m: healthDetails.cpu.loadAvg1m,
                tasks: taskStats
            },
            deploymentActivity: {
                isDemo: deploymentStats.demoCount > 0,
                series: activitySeries
            },
            pipeline: {
                mode: pipeline.mode,
                name: pipeline.pipelineName,
                status: pipeline.status,
                currentStage: pipeline.currentStage,
                buildNumber: pipeline.buildNumber,
                stages: pipeline.stages
            },
            recentDeployments,
            health: healthDetails.components,
            infrastructure: {
                docker: dockerStatus,
                aws: awsSummary,
                jenkins: jenkinsStatus,
                nginx: nginx.getNginxStatus(),
                database: getDatabaseStatus()
            },
            recentActivity: activity,
            alerts,
            projects: store.getProjects(),
            unreadNotifications: notifications.unreadCount
        });
    } catch (err) {
        return next(err);
    }
}

async function getSettingsSummary(req, res) {
    // Strictly non-sensitive status only — NEVER return tokens, keys, or passwords
    const db = getDatabaseStatus();
    const awsSummary = aws.getAwsStatusSummary();
    const jenkinsStatus = await jenkins.getJenkinsStatus();
    const dockerStatus = await docker.getContainerStatus();
    const nginxStatus = nginx.getNginxStatus();

    return sendSuccess(res, {
        general: {
            appName: config.appName,
            version: config.version,
            environment: config.nodeEnv,
            port: config.port,
            storageEngine: db.engine,
            storageMode: db.mode,
            demoModeEnabled: config.allowDemoMode,
            adminAuthConfigured: Boolean(config.adminApiKey),
            dockerActionsEnabled: config.allowDockerActions
        },
        integrations: {
            github: {
                configured: Boolean(config.githubRepo),
                repo: config.githubRepo || null,
                branch: config.githubBranch || "main",
                tokenConfigured: Boolean(config.githubToken)
            },
            jenkins: {
                configured: jenkins.isConfigured(),
                urlConfigured: Boolean(config.jenkinsUrl),
                job: config.jenkinsJob,
                credentialsConfigured: Boolean(config.jenkinsUser && config.jenkinsApiToken),
                status: jenkinsStatus.mode,
                message: jenkinsStatus.message
            },
            aws: {
                configured: awsSummary.mode === "configured",
                region: awsSummary.region,
                credentialsConfigured: awsSummary.hasCredentials,
                sdkInstalled: awsSummary.sdkInstalled,
                dashboardName: awsSummary.dashboardName,
                alarmName: awsSummary.alarmName,
                status: awsSummary.mode,
                message: awsSummary.message
            },
            docker: {
                mode: dockerStatus.mode,
                connected: dockerStatus.connected,
                actionsEnabled: dockerStatus.actionsEnabled,
                message: dockerStatus.message
            },
            nginx: {
                mode: nginxStatus.mode,
                connected: nginxStatus.connected,
                message: nginxStatus.message
            }
        }
    });
}

module.exports = {
    getOverview,
    getSettingsSummary
};
