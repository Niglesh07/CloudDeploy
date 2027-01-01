# CloudDeploy – Automated DevOps Deployment & Monitoring

## Project Overview

CloudDeploy is an end-to-end DevOps project that automates application building, testing, containerization, deployment, and monitoring using modern DevOps and AWS tools.

The project demonstrates how a Node.js application can be deployed to an AWS EC2 instance using Jenkins, Docker, and Nginx, with monitoring through Amazon CloudWatch.

## Architecture

GitHub → Jenkins → Node.js Build & Test → Docker Image → AWS EC2 → Nginx → CloudWatch

## Technologies Used

- **Application:** Node.js, Express.js
- **Version Control:** Git, GitHub
- **CI/CD:** Jenkins
- **Containerization:** Docker
- **Cloud Platform:** AWS
- **Deployment:** Amazon EC2
- **Web Server:** Nginx
- **Monitoring:** Amazon CloudWatch

## Project Features

- Node.js application with REST API endpoints.
- GitHub source code management.
- Jenkins automated build and testing pipeline.
- Docker image creation.
- Application deployment on AWS EC2.
- Nginx reverse proxy configuration.
- EC2 CPU utilization monitoring.
- CloudWatch CPU alarm with an 80% threshold.
- Application and Nginx log monitoring through CloudWatch Logs.

## Monitoring

CloudWatch monitoring includes:

- EC2 CPU utilization metrics.
- `CloudDeploy-High-CPU` alarm.
- Nginx access logs.
- Nginx error logs.
- Docker application logs.
- CloudDeploy monitoring dashboard.

CloudWatch log retention is configured to 7 days for the application and Nginx access log groups.

## Application Endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/health` | Health check |
| GET | `/api/tasks` | Get tasks |
| POST | `/api/tasks` | Create a task |
| PUT | `/api/tasks/:id` | Update a task |

## Run Locally

```bash
git clone https://github.com/Niglesh07/CloudDeploy.git
cd CloudDeploy
npm install
npm start
```

Open `http://localhost:3000` in your browser.

## Screenshots

Project screenshots are available in the `screenshots/` directory.

- CloudWatch monitoring dashboard
- CPU alarm
- CloudWatch logs
- EC2 instance
- Deployed application

## Project Goal

To gain practical experience in DevOps automation, CI/CD pipelines, Docker containerization, AWS cloud deployment, reverse proxy configuration, and application monitoring.

## Author

**Niglesh Sundhar**

GitHub: [Niglesh07](https://github.com/Niglesh07)