"use strict";

const config = require("../config/env");

async function getGitHubStatus() {
    const repo = config.githubRepo;
    if (!repo) {
        return {
            mode: "not_configured",
            connected: false,
            repo: null,
            message: "GITHUB_REPO is not configured."
        };
    }

    // Only make outbound requests when explicitly configured with token or in non-test runtime
    if (process.env.NODE_ENV === "test") {
        return {
            mode: "not_configured",
            connected: false,
            repo,
            branch: config.githubBranch,
            hasToken: Boolean(config.githubToken),
            message: "Skipped external GitHub call in test mode."
        };
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    try {
        const headers = {
            Accept: "application/vnd.github+json",
            "User-Agent": "CloudDeploy-Dashboard"
        };
        if (config.githubToken) {
            headers.Authorization = `Bearer ${config.githubToken}`;
        }

        const res = await fetch(`https://api.github.com/repos/${repo}/commits?sha=${encodeURIComponent(config.githubBranch)}&per_page=5`, {
            headers,
            signal: controller.signal
        });
        if (!res.ok) {
            throw new Error(`GitHub API HTTP ${res.status}`);
        }
        const commits = await res.json();
        return {
            mode: "live",
            connected: true,
            repo,
            branch: config.githubBranch,
            hasToken: Boolean(config.githubToken),
            recentCommits: (Array.isArray(commits) ? commits : []).map(c => ({
                sha: String(c.sha || "").slice(0, 7),
                message: String(c.commit?.message || "").split("\n")[0],
                author: c.commit?.author?.name || "unknown",
                date: c.commit?.author?.date || null
            })),
            message: `Connected to GitHub repository ${repo}`
        };
    } catch (err) {
        return {
            mode: "unreachable",
            connected: false,
            repo,
            branch: config.githubBranch,
            hasToken: Boolean(config.githubToken),
            recentCommits: [],
            message: `GitHub API unreachable (${err.message})`
        };
    } finally {
        clearTimeout(timer);
    }
}

module.exports = {
    getGitHubStatus
};
