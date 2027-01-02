"use strict";

const deploymentService = require("../services/deploymentService");
const pipelineService = require("../services/pipelineService");
const { sendSuccess } = require("../utils/response");

function listDeployments(req, res) {
    return sendSuccess(res, deploymentService.listDeployments(req.query));
}

function getDeployment(req, res, next) {
    try {
        return sendSuccess(res, deploymentService.getDeploymentById(req.params.id));
    } catch (err) {
        return next(err);
    }
}

async function triggerDeployment(req, res, next) {
    try {
        const result = await deploymentService.triggerDeployment(req.validated, "admin");
        return sendSuccess(res, result, 202);
    } catch (err) {
        return next(err);
    }
}

async function getPipeline(req, res, next) {
    try {
        const overview = await pipelineService.getPipelineOverview();
        return sendSuccess(res, overview);
    } catch (err) {
        return next(err);
    }
}

module.exports = {
    listDeployments,
    getDeployment,
    triggerDeployment,
    getPipeline
};
