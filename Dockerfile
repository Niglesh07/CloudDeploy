# Use Node.js 22 Alpine as base image
FROM node:22-alpine

# Set working directory
WORKDIR /app

# Production environment defaults
ENV NODE_ENV=production
ENV PORT=3000

# Copy package manifests and install production dependencies reproducibly
COPY package*.json ./
RUN npm ci --omit=dev && npm cache clean --force

# Copy application source and assign ownership to non-root node user
COPY --chown=node:node . .

# Run as non-root user for container hardening
USER node

# Expose application port
EXPOSE 3000

# Container healthcheck against the real /health endpoint
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1:${PORT}/health || exit 1

# Start the application
CMD ["npm", "start"]
