"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const config = require("../config/env");

function hasSharedCredentialsFile() {
    if (process.env.AWS_SHARED_CREDENTIALS_FILE) {
        return fs.existsSync(process.env.AWS_SHARED_CREDENTIALS_FILE);
    }
    const defaultPath = path.join(os.homedir(), ".aws", "credentials");
    return fs.existsSync(defaultPath);
}

function hasAwsCredentials() {
    return Boolean(
        config.hasAwsEnvCredentials ||
        config.useAwsIamRole ||
        hasSharedCredentialsFile()
    );
}

function hasAwsSdk() {
    try {
        require.resolve("@aws-sdk/client-ec2");
        require.resolve("@aws-sdk/client-cloudwatch");
        return true;
    } catch {
        return false;
    }
}

/**
 * AWS EC2 & CloudWatch status & metrics integration.
 * - Never exposes AWS_ACCESS_KEY_ID or AWS_SECRET_ACCESS_KEY.
 * - Never fabricates live EC2 or CloudWatch metrics when not connected.
 */
async function getAwsOverview(range = "3h") {
    const credentialsConfigured = hasAwsCredentials();
    const sdkInstalled = hasAwsSdk();
    const configured = Boolean(config.awsRegion && credentialsConfigured);

    const allowedRanges = ["1h", "3h", "12h", "1d", "7d"];
    const selectedRange = allowedRanges.includes(range) ? range : "3h";

    // Reference metadata from environment only (never hardcoded fake live state)
    const configuredMetadata = {
        region: config.awsRegion || null,
        instanceId: config.awsInstanceId || null,
        instanceType: config.awsInstanceType || null,
        availabilityZone: config.awsAvailabilityZone || null,
        publicIp: config.awsPublicIp || null,
        cloudWatchDashboard: config.awsCloudWatchDashboard || null,
        cloudWatchAlarm: config.awsCloudWatchAlarm || null
    };

    if (!configured || !sdkInstalled) {
        const missing = [];
        if (!config.awsRegion) missing.push("AWS_REGION");
        if (!credentialsConfigured) missing.push("AWS IAM role (AWS_USE_IAM_ROLE=true) or server-side AWS credentials");
        if (!sdkInstalled) missing.push("@aws-sdk/client-ec2 and @aws-sdk/client-cloudwatch packages");

        return {
            mode: "not_configured",
            connected: false,
            range: selectedRange,
            message: `Live AWS monitoring requires backend configuration: ${missing.join(", ")}.`,
            missing,
            configuredMetadata,
            instance: null,
            alarms: [],
            metrics: {
                cpuUtilization: [],
                networkIn: [],
                networkOut: [],
                statusCheckFailed: []
            },
            setupGuide: [
                "Prefer attaching an IAM Role with read-only EC2/CloudWatch permissions instead of static keys.",
                "Install SDK packages on the backend: npm install @aws-sdk/client-ec2 @aws-sdk/client-cloudwatch",
                "Set AWS_REGION, AWS_EC2_INSTANCE_ID, and AWS_USE_IAM_ROLE=true in server .env (never in frontend code).",
                "Confirm EC2 security group follows least privilege (SSH restricted or Session Manager only; no 0.0.0.0/0 all-traffic rule)."
            ]
        };
    }

    // Real AWS SDK query path when packages + credentials are configured
    try {
        // eslint-disable-next-line global-require
        const { EC2Client, DescribeInstancesCommand, DescribeInstanceStatusCommand } = require("@aws-sdk/client-ec2");
        // eslint-disable-next-line global-require
        const { CloudWatchClient, GetMetricStatisticsCommand, DescribeAlarmsCommand } = require("@aws-sdk/client-cloudwatch");

        const ec2 = new EC2Client({ region: config.awsRegion });
        const cw = new CloudWatchClient({ region: config.awsRegion });

        let instance = null;
        if (config.awsInstanceId) {
            const [descRes, statusRes] = await Promise.all([
                ec2.send(new DescribeInstancesCommand({ InstanceIds: [config.awsInstanceId] })),
                ec2.send(new DescribeInstanceStatusCommand({ InstanceIds: [config.awsInstanceId], IncludeAllInstances: true }))
            ]);

            const rawInst = descRes.Reservations?.[0]?.Instances?.[0];
            const rawStatus = statusRes.InstanceStatuses?.[0];
            if (rawInst) {
                instance = {
                    instanceId: rawInst.InstanceId,
                    instanceType: rawInst.InstanceType,
                    state: rawInst.State?.Name || "unknown",
                    availabilityZone: rawInst.Placement?.AvailabilityZone || null,
                    publicIp: rawInst.PublicIpAddress || null,
                    privateIp: rawInst.PrivateIpAddress || null,
                    launchTime: rawInst.LaunchTime ? new Date(rawInst.LaunchTime).toISOString() : null,
                    systemStatus: rawStatus?.SystemStatus?.Status || "unknown",
                    instanceStatus: rawStatus?.InstanceStatus?.Status || "unknown"
                };
            }
        }

        const rangeMsMap = {
            "1h": 3_600_000,
            "3h": 3 * 3_600_000,
            "12h": 12 * 3_600_000,
            "1d": 24 * 3_600_000,
            "7d": 7 * 24 * 3_600_000
        };
        const endTime = new Date();
        const startTime = new Date(endTime.getTime() - rangeMsMap[selectedRange]);
        const period = selectedRange === "7d" ? 3600 : selectedRange === "1d" ? 900 : 300;

        async function fetchMetric(metricName, stat = "Average") {
            if (!config.awsInstanceId) return [];
            const res = await cw.send(new GetMetricStatisticsCommand({
                Namespace: "AWS/EC2",
                MetricName: metricName,
                Dimensions: [{ Name: "InstanceId", Value: config.awsInstanceId }],
                StartTime: startTime,
                EndTime: endTime,
                Period: period,
                Statistics: [stat]
            }));
            return (res.Datapoints || [])
                .sort((a, b) => new Date(a.Timestamp) - new Date(b.Timestamp))
                .map(dp => ({
                    timestamp: new Date(dp.Timestamp).toISOString(),
                    value: Number((dp[stat] ?? 0).toFixed(2)),
                    unit: dp.Unit || ""
                }));
        }

        const [cpuUtilization, networkIn, networkOut, statusCheckFailed, alarmsRes] = await Promise.all([
            fetchMetric("CPUUtilization", "Average"),
            fetchMetric("NetworkIn", "Sum"),
            fetchMetric("NetworkOut", "Sum"),
            fetchMetric("StatusCheckFailed", "Maximum"),
            config.awsCloudWatchAlarm
                ? cw.send(new DescribeAlarmsCommand({ AlarmNames: [config.awsCloudWatchAlarm] }))
                : Promise.resolve({ MetricAlarms: [] })
        ]);

        const alarms = (alarmsRes.MetricAlarms || []).map(a => ({
            name: a.AlarmName,
            state: a.StateValue,
            reason: a.StateReason,
            threshold: a.Threshold,
            metricName: a.MetricName,
            updatedAt: a.StateUpdatedTimestamp ? new Date(a.StateUpdatedTimestamp).toISOString() : null
        }));

        return {
            mode: "live",
            connected: true,
            range: selectedRange,
            message: "Connected to AWS EC2 and CloudWatch.",
            missing: [],
            configuredMetadata,
            instance,
            alarms,
            metrics: {
                cpuUtilization,
                networkIn,
                networkOut,
                statusCheckFailed
            },
            setupGuide: []
        };
    } catch (err) {
        return {
            mode: "error",
            connected: false,
            range: selectedRange,
            message: `AWS API request failed: ${err.message}`,
            missing: [],
            configuredMetadata,
            instance: null,
            alarms: [],
            metrics: {
                cpuUtilization: [],
                networkIn: [],
                networkOut: [],
                statusCheckFailed: []
            },
            setupGuide: []
        };
    }
}

function getAwsStatusSummary() {
    const credentialsConfigured = hasAwsCredentials();
    const sdkInstalled = hasAwsSdk();
    const configured = Boolean(config.awsRegion && credentialsConfigured && sdkInstalled);
    return {
        mode: configured ? "configured" : "not_configured",
        connected: false,
        region: config.awsRegion || null,
        hasCredentials: credentialsConfigured,
        sdkInstalled,
        dashboardName: config.awsCloudWatchDashboard || null,
        alarmName: config.awsCloudWatchAlarm || null,
        message: configured
            ? `AWS SDK configured for ${config.awsRegion}`
            : "AWS integration required (credentials/region/SDK not configured on server)"
    };
}

module.exports = {
    getAwsOverview,
    getAwsStatusSummary
};
