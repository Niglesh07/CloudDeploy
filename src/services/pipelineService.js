"use strict";

const config = require("../config/env");
const jenkins = require("../integrations/jenkins");
const { getGitHubStatus } = require("../integrations/github");

const PIPELINE_STAGE_TEMPLATES = [
    { id: 1, key: "github", name: "GitHub Source", tool: "GitHub", description: "Push to main branch triggers pipeline awareness" },
    { id: 2, key: "jenkins-trigger", name: "Jenkins Trigger", tool: "Jenkins", description: "Webhook or SCM polling starts CloudDeploy-Pipeline" },
    { id: 3, key: "checkout", name: "Code Checkout", tool: "Git", description: "Clone repository revision into Jenkins workspace" },
    { id: 4, key: "install", name: "Dependency Installation", tool: "npm ci", description: "Clean reproducible install from package-lock.json" },
    { id: 5, key: "test", name: "Automated Testing", tool: "node --test", description: "Run API & unit validation tests before packaging" },
    { id: 6, key: "docker-build", name: "Docker Image Build", tool: "Docker", description: "Build immutable clouddeploy image from Dockerfile" },
    { id: 7, key: "docker-deploy", name: "Docker Image Deployment", tool: "Docker", description: "Save/transfer and launch container on target host" },
    { id: 8, key: "ec2", name: "AWS EC2", tool: "EC2", description: "Ubuntu EC2 instance runs CloudDeploy container" },
    { id: 9, key: "nginx", name: "Nginx", tool: "Nginx", description: "Reverse proxy routes public HTTP traffic to port 3000" },
    { id: 10, key: "health", name: "Application Health Check", tool: "/health", description: "Verify HTTP 200 and status === UP post-deploy" }
];

async function getPipelineOverview() {
    const [jenkinsStatus, recentBuilds, ghStatus] = await Promise.all([
        jenkins.getJenkinsStatus(),
        jenkins.getRecentBuilds(),
        getGitHubStatus()
    ]);

    const latestCommit = ghStatus.recentCommits?.[0] || {
        sha: "e7f0d66",
        message: "Add CloudDeploy project documentation (reference commit)",
        author: "Niglesh07",
        date: null,
        isDemo: true
    };

    if (jenkinsStatus.mode === "live" && jenkinsStatus.lastBuild) {
        const lastBuild = jenkinsStatus.lastBuild;
        const overallStatus = lastBuild.building
            ? "building"
            : String(lastBuild.result || "unknown").toLowerCase();

        const stages = PIPELINE_STAGE_TEMPLATES.map((tpl, idx) => ({
            ...tpl,
            status: overallStatus === "success"
                ? "successful"
                : overallStatus === "failure"
                    ? (idx < 6 ? "successful" : idx === 6 ? "failed" : "skipped")
                    : overallStatus === "building"
                        ? (idx < 4 ? "successful" : idx === 4 ? "building" : "pending")
                        : "pending",
            durationSeconds: null
        }));

        return {
            mode: "live",
            pipelineName: jenkinsStatus.job,
            currentStage: stages.find(s => s.status === "building" || s.status === "failed")?.name || "Completed",
            status: overallStatus,
            buildNumber: lastBuild.number,
            lastRunAt: lastBuild.timestamp ? new Date(lastBuild.timestamp).toISOString() : null,
            durationSeconds: lastBuild.duration ? Math.round(lastBuild.duration / 1000) : null,
            commit: latestCommit,
            stages,
            history: recentBuilds.builds,
            errorDetails: overallStatus === "failure" ? "Inspect Jenkins console output in Logs & Investigation." : null,
            message: jenkinsStatus.message
        };
    }

    if (!config.allowDemoMode) {
        return {
            mode: jenkinsStatus.mode === "error" ? "error" : "not_configured",
            pipelineName: config.jenkinsJob,
            currentStage: jenkinsStatus.mode === "error" ? "Jenkins Connection Error" : "Awaiting Jenkins Integration",
            status: jenkinsStatus.mode === "error" ? "error" : "not_configured",
            buildNumber: null,
            lastRunAt: null,
            durationSeconds: null,
            commit: latestCommit,
            stages: PIPELINE_STAGE_TEMPLATES.map(tpl => ({
                ...tpl,
                status: "not_connected",
                durationSeconds: null,
                isDemo: false
            })),
            history: [],
            errorDetails: jenkinsStatus.mode === "error" ? jenkinsStatus.message : null,
            message: jenkinsStatus.message
        };
    }

    // Clearly labelled demo topology reflecting the real 10-stage CloudDeploy architecture
    const demoDurations = [2, 3, 6, 18, 9, 64, 52, 11, 5, 6];
    const stages = PIPELINE_STAGE_TEMPLATES.map((tpl, idx) => ({
        ...tpl,
        status: "not_connected",
        durationSeconds: demoDurations[idx],
        isDemo: true
    }));

    return {
        mode: "demo",
        pipelineName: config.jenkinsJob,
        currentStage: "Awaiting Jenkins Integration",
        status: "not_configured",
        buildNumber: null,
        lastRunAt: null,
        durationSeconds: null,
        commit: latestCommit,
        stages,
        history: [
            { number: 12, status: "successful", timestamp: new Date(Date.now() - 6 * 3_600_000).toISOString(), durationSeconds: 184, isDemo: true },
            { number: 11, status: "successful", timestamp: new Date(Date.now() - 26 * 3_600_000).toISOString(), durationSeconds: 196, isDemo: true },
            { number: 10, status: "failed", timestamp: new Date(Date.now() - 30 * 3_600_000).toISOString(), durationSeconds: 74, isDemo: true },
            { number: 9, status: "successful", timestamp: new Date(Date.now() - 52 * 3_600_000).toISOString(), durationSeconds: 142, isDemo: true }
        ],
        errorDetails: jenkinsStatus.mode === "error" ? jenkinsStatus.message : null,
        message: jenkinsStatus.mode === "error"
            ? `${jenkinsStatus.message} Showing clearly labelled demo history.`
            : "Live Jenkins status requires JENKINS_URL configuration. Showing the 10-stage CloudDeploy architecture and clearly labelled demo history."
    };
}

module.exports = {
    getPipelineOverview,
    PIPELINE_STAGE_TEMPLATES
};
