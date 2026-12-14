# FreshMart Supermarket Management System (Kigali)

DevOps & full-stack implementation for **FreshMart**, a 3-branch supermarket chain in Kigali (**Kigali Heights `KH-01`**, **Kimironko `KM-02`**, **Nyabugogo `NY-03`**) supporting:
- **Point of Sale (POS)** checkout
- **Inventory control** across branches with low-stock indicators
- **Supplier ordering** and order receiving (auto-increments branch stock)
- **Customer loyalty** points & tiering (`BRONZE`, `SILVER`, `GOLD`)
- **Daily sales reporting** per branch and top-selling products

---

## How This Solution Solves FreshMart's Operational Problems

| Problem | DevOps Solution Implemented |
| :--- | :--- |
| **Inconsistent environments across developer PCs and branch servers** | Multi-stage Dockerfiles (`backend/Dockerfile`, `frontend/Dockerfile`) + `docker-compose.yml` pinning Node 20 Alpine, Nginx 1.27 Alpine, and PostgreSQL 16 Alpine. |
| **Manual, slow, error-prone deployments** | Declarative CI/CD via `Jenkinsfile` and GitHub Actions (`.github/workflows/ci.yml`, `.github/workflows/release.yml`). |
| **Defects and security vulnerabilities found after release** | Automated unit + integration tests (`backend/tests/`, `frontend/tests/`) + SAST (`security/semgrep-rules.yml`, `npm audit`, Trivy image scan). |
| **Updates interrupting cashiers during trading hours** | Kubernetes & Helm `RollingUpdate` strategy (`maxUnavailable: 0`, `maxSurge: 1`), `readinessProbe` (`/ready`), `livenessProbe` (`/health`), and graceful `SIGTERM` connection draining in `backend/src/server.js`. |

---

## Project Structure

```text
FreshMart Supermarket Management System/
├── backend/                  # Express REST API, unit & integration tests, Dockerfile
├── frontend/                 # Web UI (POS, Inventory, Suppliers, Loyalty, Reports), Nginx template, Dockerfile
├── database/init.sql         # PostgreSQL schema & 3-branch Kigali seed data
├── docker-compose.yml        # Multi-container orchestration (db + backend + frontend)
├── Jenkinsfile               # Declarative Jenkins CI/CD pipeline (Tasks 3, 4, 5, 7)
├── security/semgrep-rules.yml# Custom Semgrep SAST rules (Task 5)
├── .github/workflows/        # GitHub Actions CI & automated release workflows (Task 6)
├── k8s/                      # Raw Kubernetes / Minikube manifests (Task 8)
└── helm/freshmart/           # Parameterized Helm chart for dev & prod (Task 9)
```

---

## Task-by-Task Guide

### Task 1: Build and Run FreshMart with Docker
```bash
# Build images individually
docker build -t freshmart-backend:1.0.0 ./backend
docker build -t freshmart-frontend:1.0.0 ./frontend

# Create network and run PostgreSQL, Backend, and Frontend
docker network create freshmart-net
docker run -d --name freshmart-db --network freshmart-net \
  -e POSTGRES_USER=freshmart -e POSTGRES_PASSWORD=freshmart_pass -e POSTGRES_DB=freshmart_db \
  -v "${PWD}/database/init.sql:/docker-entrypoint-initdb.d/01-init.sql:ro" \
  postgres:16-alpine

docker run -d --name freshmart-backend --network freshmart-net -p 4000:4000 \
  -e PGHOST=freshmart-db -e PGUSER=freshmart -e PGPASSWORD=freshmart_pass -e PGDATABASE=freshmart_db \
  freshmart-backend:1.0.0

docker run -d --name freshmart-frontend --network freshmart-net -p 8080:80 \
  -e BACKEND_HOST=freshmart-backend -e BACKEND_PORT=4000 \
  freshmart-frontend:1.0.0
```

### Task 2: Orchestrate with Docker Compose
```bash
cp .env.example .env
docker compose up -d --build
docker compose ps
```
Open **http://localhost:8080** in your browser. Health endpoints: `http://localhost:4000/health` and `http://localhost:4000/ready`.

### Task 3, 4, 5, 7: Declarative Jenkins Pipeline (Build, Tests, SAST, Auto-Deploy)
`Jenkinsfile` defines the end-to-end declarative pipeline:
1. **Checkout & Install/Lint** (`Task 3`)
2. **Unit & Integration Tests** (`Task 4`) — `backend/tests/unit/loyalty.test.js`, `backend/tests/integration/api.test.js`, `frontend/tests/utils.test.js`
3. **SAST & Security Scan** (`Task 5`) — `npm audit`, Semgrep (`security/semgrep-rules.yml` + `auto`), and Trivy image vulnerability scan
4. **Build Docker Images** (`Task 3`)
5. **Deploy to FreshMart System + Smoke Tests** (`Task 7`) — supports both `docker-compose` and `kubernetes-helm` targets via the `DEPLOY_TARGET` parameter.

Run tests locally anytime:
```bash
cd backend && npm test
cd ../frontend && npm test
```

### Task 6: Automate Releases with GitHub Actions
- `.github/workflows/ci.yml`: Runs on pushes/PRs to `main` and `develop` (unit/integration tests, Semgrep SAST, `npm audit`, Docker build, Trivy scan).
- `.github/workflows/release.yml`: Triggered on version tags (`git tag v1.0.0 && git push origin v1.0.0`) or `workflow_dispatch`. Publishes images to GHCR, packages the Helm chart (`.tgz`), and creates a GitHub Release.

### Task 8: Deploy FreshMart to Local Kubernetes (Minikube)
```bash
minikube start

# Build images directly inside Minikube's Docker daemon
eval $(minikube -p minikube docker-env)   # PowerShell: minikube -p minikube docker-env | Invoke-Expression
docker build -t freshmart-backend:1.0.0 ./backend
docker build -t freshmart-frontend:1.0.0 ./frontend

# Apply manifests in k8s/
kubectl apply -f k8s/namespace.yaml
kubectl apply -f k8s/
kubectl rollout status deployment/backend -n freshmart
kubectl rollout status deployment/frontend -n freshmart

# Open frontend in browser
minikube service frontend -n freshmart
```

### Task 9: Package and Deploy with Helm Charts
```bash
# Validate and package the chart
helm lint ./helm/freshmart
helm package ./helm/freshmart

# Deploy (or upgrade with zero downtime)
helm upgrade --install freshmart ./helm/freshmart \
  --namespace freshmart \
  --create-namespace \
  --wait

# Verify release
helm list -n freshmart
kubectl get pods -n freshmart
```
For production overrides (3 replicas, Ingress enabled), use `-f ./helm/freshmart/values-prod.yaml`.
