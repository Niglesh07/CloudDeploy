# CloudDeploy — DevOps CI/CD Deployment & Monitoring Platform

## Project Overview

**CloudDeploy** is a full-stack DevOps CI/CD deployment management and monitoring platform built with **Node.js**, **Express.js**, **modular HTML/CSS/JS**, **Docker**, **Jenkins**, **AWS EC2**, **Nginx**, and **Amazon CloudWatch**.

It preserves all original CloudDeploy endpoints and task-management capabilities while upgrading the application into a responsive SaaS-style operations dashboard with dark/light theming, honest live/demo/not-configured integration states, security hardening, centralized logs, and automated API testing.

---

## Architecture

```text
GitHub (main)
   ↓
Jenkins Pipeline (CloudDeploy-Pipeline)
   ├── npm ci
   ├── npm test (syntax + Node API tests)
   ├── docker build -t clouddeploy:latest .
   └── SSH deploy to AWS EC2
          ↓
AWS EC2 (Ubuntu) + Docker Container (:3000)
          ↓
Nginx Reverse Proxy (:80 / :443)
          ↓
Users / Browser  ←→  GET /health verification
          ↓
Amazon CloudWatch Metrics, Dashboard & Alarms
```

### Backend Structure

```text
server.js                     # Thin entrypoint (keeps Dockerfile & Jenkinsfile compatible)
src/
  config/
    env.js                    # Typed .env loader (no hardcoded secrets)
    database.js               # PostgreSQL pool (optional) + graceful dev store fallback
  controllers/                # Request handlers separated from business logic
  integrations/
    docker.js                 # Safe Docker Engine socket/HTTP client (no shell exec)
    aws.js                    # AWS EC2 & CloudWatch SDK integration (server-side only)
    jenkins.js                # Jenkins REST API integration
    github.js                 # GitHub commits metadata integration
    nginx.js                  # Read-only Nginx access/error log reader
  middleware/
    security.js               # Security headers (CSP, nosniff, X-Frame-Options), CORS, rate limit
    logger.js                 # Secret-redacted request logger + live log buffer
    auth.js                   # Fail-closed timing-safe ADMIN_API_KEY guard
    validation.js             # Input validation & sanitization
    errorHandler.js           # Centralized 404 & error handler
  models/
    schema.sql                # Production PostgreSQL schema
    migrations/001_init.sql   # Initial SQL migration
    store.js                  # Repository store (memory / JSON dev store / PostgreSQL ready)
  routes/                     # Express 5 modular routers
  services/                   # Business logic (health, tasks, deployments, pipeline, logs, activity)
  utils/                      # Response helpers, secret redaction, identifier validation
  app.js                      # Importable Express app factory
  server.js                   # HTTP server bootstrap & graceful shutdown
```

### Frontend Structure (`public/`)

Zero-build, offline-capable ES Modules with responsive dark (default) and light themes and custom SVG charts:

- `Dashboard` — Live server stats, deployment activity chart, 10-stage pipeline summary, recent deployments, component health, activity feed, alerts
- `Deployments` — Full deployment lifecycle tracking (`pending`, `building`, `testing`, `deploying`, `successful`, `failed`, `cancelled`), filters, logs modal, guarded trigger flow
- `CI/CD Pipeline` — Interactive 10-stage delivery pipeline visualization & build history
- `Docker` — Container inventory, ports, inspect/logs modals, guarded `start`/`stop`/`restart`
- `AWS EC2 / CW` — EC2 instance status & CloudWatch charts (honest `Integration Required` state when unconfigured)
- `Logs & Debug` — Multi-source logs, severity/date/keyword filtering, copy, CSV export (admin-gated), investigation panel separating **detected facts** from **suggestions**
- `Health Monitor` — Live `GET /health` & `/api/health/details` with configurable auto-refresh interval
- `Tasks` — Enhanced CRUD with priority, category, due date, description, search, filter, sort, progress bar
- `Activity & Alerts` — Audit feed and read/unread notification center by category
- `Settings` — Theme, refresh preferences, memory-only session admin key, and read-only server integration statuses

---

## Technology Stack

- **Runtime & Backend:** Node.js 22, Express 5
- **Frontend:** Vanilla HTML5, CSS3 (Design Tokens), ES Modules, Inline SVG Icons & Charts
- **Database (optional production):** PostgreSQL (`src/models/schema.sql`) with dev JSON/memory fallback
- **CI/CD & Infra:** Git, GitHub, Jenkins, Docker, AWS EC2, Nginx, Amazon CloudWatch
- **Testing:** Built-in Node.js test runner (`node --test`)

---

## Installation & Running Locally

```bash
git clone https://github.com/Niglesh07/CloudDeploy.git
cd CloudDeploy
cp .env.example .env    # Optional: customize local configuration
npm install
npm start
```

Open `http://localhost:3000`.

For development with auto-reload:

```bash
npm run dev
```

---

## Environment Variables

Copy `.env.example` to `.env` (never commit `.env`):

| Variable | Purpose | Default |
|---|---|---|
| `PORT` | HTTP server port | `3000` |
| `NODE_ENV` | Runtime environment | `development` |
| `STORAGE_MODE` | `file`, `memory`, or `postgres` | `file` |
| `DATABASE_URL` | PostgreSQL connection URI (requires `npm install pg`) | empty |
| `ALLOW_DEMO_MODE` | Show clearly labelled demo records when integrations are unreachable | `true` |
| `ADMIN_API_KEY` | Required for Docker mutations, deployment triggers, and CSV log download | empty (fail-closed) |
| `ALLOW_DOCKER_ACTIONS` | Enable real Docker `start`/`stop`/`restart` when `ADMIN_API_KEY` is set | `false` |
| `DOCKER_SOCKET` / `DOCKER_HOST` | Docker Engine socket path or HTTP engine URL | platform socket |
| `AWS_REGION`, `AWS_USE_IAM_ROLE` | Enable live EC2 & CloudWatch queries (requires `@aws-sdk/client-ec2` & `@aws-sdk/client-cloudwatch`) | empty |
| `JENKINS_URL`, `JENKINS_JOB`, `JENKINS_USER`, `JENKINS_API_TOKEN` | Connect live Jenkins pipeline status & console logs | empty |
| `GITHUB_REPO`, `GITHUB_BRANCH`, `GITHUB_TOKEN` | Fetch commit metadata from GitHub API | `Niglesh07/CloudDeploy` |
| `NGINX_ENABLED`, `NGINX_ACCESS_LOG`, `NGINX_ERROR_LOG` | Enable read-only Nginx log viewing on EC2 Linux hosts | `false` |

---

## Running Tests

```bash
npm test
```

Runs `node --check server.js` followed by automated API, validation, integration-honesty, and security guard tests in `tests/api.test.js`.

---

## Docker Commands

```bash
docker build -t clouddeploy:latest .
docker run -d --name clouddeploy-local -p 3000:3000 clouddeploy:latest
docker logs -f clouddeploy-local
docker stop clouddeploy-local && docker rm clouddeploy-local
```

The hardened `Dockerfile` uses `npm ci --omit=dev`, runs as the non-root `node` user, and defines a `HEALTHCHECK` against `/health`.

---

## Jenkins & AWS Deployment

1. **Jenkins Pipeline (`CloudDeploy-Pipeline`)**: Runs `npm ci`, `npm test`, `docker build -t clouddeploy:latest .`, transfers the image to EC2 over SSH, restarts `clouddeploy-app` on port `3000`, and verifies `GET /health` returns `{ status: "UP" }`.
2. **AWS EC2 & Security Group Hardening**:
   - Never leave an `All traffic` (`0.0.0.0/0`) inbound rule enabled.
   - Allow `80` (HTTP) / `443` (HTTPS) publicly only if intended.
   - Restrict `22` (SSH) to your trusted IP or use AWS Systems Manager Session Manager.
   - Keep port `3000` internal behind Nginx.
3. **CloudWatch Monitoring**:
   - Standard EC2 metrics: `CPUUtilization`, `NetworkIn`, `NetworkOut`, `StatusCheckFailed`.
   - Dashboard: `CloudDeploy-Monitoring-Dashboard`.
   - Alarm: `CloudDeploy-High-CPU`.
   - Prefer attaching an IAM Role with read-only CloudWatch/EC2 permissions rather than static AWS access keys.

---

## API Documentation

### Legacy-Compatible Endpoints (Unchanged Contracts)

| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/health` | Health check (`{ status: "UP", message: "..." }` + uptime/version) |
| `GET` | `/api/tasks` | List tasks (supports `search`, `status`, `priority`, `category`, `sort`) |
| `POST` | `/api/tasks` | Create a task (`title`, optional `description`, `priority`, `category`, `dueDate`) |
| `PUT` | `/api/tasks/:id` | Update a task (`completed` and/or editable fields) |
| `DELETE` | `/api/tasks/:id` | Delete a task |

### Platform Endpoints

| Method | Endpoint | Auth | Purpose |
|---|---|---|---|
| `GET` | `/api/health/details` | Public | Detailed component health, CPU load, memory |
| `GET` | `/api/tasks/stats` | Public | Task completion metrics |
| `GET` | `/api/overview` | Public | Aggregated dashboard statistics & charts |
| `GET` | `/api/settings` | Public | Non-sensitive runtime & integration status |
| `GET` | `/api/deployments` | Public | Deployment list & filters |
| `GET` | `/api/deployments/:id` | Public | Single deployment & logs |
| `POST` | `/api/deployments/trigger` | `X-Admin-Key` | Trigger real Jenkins build (returns `503` + `pending` if Jenkins unconfigured) |
| `GET` | `/api/pipeline` | Public | 10-stage CI/CD pipeline status & history |
| `GET` | `/api/docker/containers` | Public | List containers (live or clearly labelled demo) |
| `GET` | `/api/docker/containers/:id/inspect` | Public | Inspect container (redacts env var values) |
| `GET` | `/api/docker/containers/:id/logs` | Public | Fetch container logs (secret-redacted) |
| `POST` | `/api/docker/containers/:id/:action` | `X-Admin-Key` | `start` / `stop` / `restart` (requires `ALLOW_DOCKER_ACTIONS=true`) |
| `GET` | `/api/aws/overview?range=3h` | Public | EC2 & CloudWatch metrics or `not_configured` state |
| `GET` | `/api/logs` | Public | Multi-source log query + investigation summary |
| `GET` | `/api/logs/download` | `X-Admin-Key` | Export filtered logs as formula-safe CSV |
| `GET` | `/api/activity` | Public | Audit activity feed |
| `GET` | `/api/notifications` | Public | Notification center (`unreadCount`, items) |
| `POST` | `/api/notifications/:id/read` | Public | Mark notification as read |
| `POST` | `/api/notifications/read-all` | Public | Mark all notifications as read |

---

## Security Notes

- **Fail-closed administrative endpoints:** Docker mutations, deployment triggers, and CSV log exports return `403` when `ADMIN_API_KEY` is unset and `401` on invalid credentials (timing-safe comparison).
- **No command injection:** Docker integration uses the Engine HTTP/socket API directly (`node:http`) with validated container IDs — never shell `exec`.
- **No exposed secrets:** `.env` is ignored; frontend never receives AWS/GitHub/Jenkins credentials and never writes secrets to `localStorage`.
- **Secret redaction:** Log output masks AWS keys, GitHub tokens, Bearer headers, private keys, and key/password assignments.
- **CSP & XSS protection:** Strict `Content-Security-Policy`, no inline scripts, safe `textContent` DOM rendering.

---

## Troubleshooting

- **Docker shows Demo Mode:** Verify Docker Desktop / daemon is running and `DOCKER_SOCKET` or `DOCKER_HOST` is accessible to the Node process.
- **AWS shows Integration Required:** Install `@aws-sdk/client-ec2` and `@aws-sdk/client-cloudwatch`, set `AWS_REGION` and `AWS_USE_IAM_ROLE=true` (or server-side credentials), and restart.
- **Nginx 502 on EC2:** Run `sudo nginx -t`, check `/var/log/nginx/error.log`, confirm `docker ps`, and test `curl -i http://127.0.0.1:3000/health`.
- **PostgreSQL Setup:** Install `pg` (`npm install pg`), apply `src/models/migrations/001_init.sql`, and set `DATABASE_URL` in `.env`.

---

## Screenshots

Existing AWS/EC2/CloudWatch screenshots are preserved in `screenshots/`.

## Author

**Niglesh Sundhar** — [github.com/Niglesh07](https://github.com/Niglesh07)