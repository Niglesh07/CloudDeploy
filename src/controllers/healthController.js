"use strict";

const healthService = require("../services/healthService");
const { sendSuccess } = require("../utils/response");

function getHealth(req, res) {
    // Preserve exact legacy contract: HTTP 200 with status: "UP" and message
    res.status(200).json(healthService.getBasicHealth());
}

async function getHealthDetails(req, res, next) {
    try {
        const details = await healthService.getDetailedHealth();
        return sendSuccess(res, details);
    } catch (err) {
        return next(err);
    }
}

module.exports = {
    getHealth,
    getHealthDetails
};
