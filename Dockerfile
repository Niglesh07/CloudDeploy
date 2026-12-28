
# Use Node.js 22 as the base image
FROM node:22-alpine

# Set working directory
WORKDIR /app

# Copy package files
COPY package*.json ./

# Install production dependencies
RUN npm install --omit=dev

# Copy application files
COPY . .

# Set application port
ENV PORT=3000

# Expose application port
EXPOSE 3000

# Start the application
CMD ["npm", "start"]
