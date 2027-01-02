"use strict";

/**
 * CloudDeploy Entrypoint
 * Keeps `node server.js`, `npm start`, `Dockerfile`, and `Jenkinsfile` compatible
 * while delegating architecture to the modular `src/` directory.
 */
const { startServer } = require("./src/server");

startServer().catch(err => {
    console.error("Failed to start CloudDeploy:", err);
    process.exit(1);
});
