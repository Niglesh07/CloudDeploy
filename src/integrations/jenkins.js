"use strict";

const config = require("../config/env");
const { redactSecrets } = require("../utils/sanitize");

function isConfigured() {
    return Boolean(config.jenkinsUrl && config.jenkinsJob);
}

function getAuthHeader() {
    if (!config.jenkinsUser || !config.jenkinsApiToken) return {};
    const encoded = Buffer.from(`${config.jenkinsUser}:${config.jenkinsApiToken}`, "utf8").toString("base64");
    return { Authorization: `Basic ${encoded}` };
}

async function jenkinsFetch(endpoint, expectJson = true) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
        const res = await fetch(`${config.jenkinsUrl}${endpoint}`, {
            headers: {
                Accept: expectJson ? "application/json" : "text/plain",
                ...getAuthHeader()
            },
            signal: controller.signal
        });
        if (!res.ok) {
            throw new Error(`Jenkins HTTP ${res.status}`);
        }
        return expectJson ? await res.json() : await res.text();
    } finally {
        clearTimeout(timer);
    }
}

async function getJenkinsStatus() {
    if (!isConfigured()) {
        return {
            mode: "not_configured",
            connected: false,
            job: config.jenkinsJob,
            message: "Configure JENKINS_URL (and optionally JENKINS_USER / JENKINS_API_TOKEN) for live CI/CD builds."
        };
    }

    try {
        const data = await jenkinsFetch(
            `/job/${encodeURIComponent(config.jenkinsJob)}/api/json?tree=name,color,lastBuild[number,result,timestamp,duration,building]`
        );
        return {
            mode: "live",
            connected: true,
            job: data.name || config.jenkinsJob,
            color: data.color,
            lastBuild: data.lastBuild || null,
            message: `Connected to Jenkins job "${data.name || config.jenkinsJob}"`
        };
    } catch (err) {
        return {
            mode: "error",
            connected: false,
            job: config.jenkinsJob,
            message: `Unable to reach Jenkins: ${err.message}`
        };
    }
}

async function getRecentBuilds() {
    if (!isConfigured()) return { mode: "not_configured", builds: [] };
    try {
        const data = await jenkinsFetch(
            `/job/${encodeURIComponent(config.jenkinsJob)}/api/json?tree=builds[number,result,timestamp,duration,building,url]{0,10}`
        );
        const builds = (data.builds || []).map(b => ({
            number: b.number,
            status: b.building ? "building" : (b.result || "unknown").toLowerCase(),
            timestamp: b.timestamp ? new Date(b.timestamp).toISOString() : null,
            durationSeconds: b.duration ? Math.round(b.duration / 1000) : null,
            url: b.url,
            isDemo: false
        }));
        return { mode: "live", builds };
    } catch (err) {
        return { mode: "error", builds: [], message: err.message };
    }
}

async function getLastBuildConsoleLogs(maxLines = 150) {
    if (!isConfigured()) {
        return { mode: "not_configured", lines: [], message: "Jenkins integration is not configured." };
    }
    try {
        const text = await jenkinsFetch(
            `/job/${encodeURIComponent(config.jenkinsJob)}/lastBuild/consoleText`,
            false
        );
        const lines = String(text || "")
            .split(/\r?\n/)
            .filter(Boolean)
            .slice(-maxLines)
            .map(l => redactSecrets(l));
        return { mode: "live", lines };
    } catch (err) {
        return { mode: "error", lines: [], message: `Could not fetch Jenkins console output: ${err.message}` };
    }
}

module.exports = {
    isConfigured,
    getJenkinsStatus,
    getRecentBuilds,
    getLastBuildConsoleLogs
};
