# VoxDesk — Deployment & Operations Guide

> **Sandbox Tooling Notice:** `docker`, `redis-server`, and `java` are not installed in this non-root container (`node v22.24.0`, `firebase CLI 15.39.0`, `python3 3.11.2`, `ffmpeg 4.4.2` are present). Docker image builds, real Redis daemon startup, and Firestore Emulator runs must be executed in CI or on a staging host.

## 1. Deployment Artifacts Included

| File | Purpose |
| :--- | :--- |
| `Dockerfile` | Multi-stage Node.js production build |
| `deploy/docker-compose.yml` | Self-hosted stack: `voxdesk` + `redis:7-alpine` (AOF + healthcheck) + `caddy` auto-HTTPS + optional `local-voice` & `ollama` profile |
| `deploy/docker-compose.ha.yml` | **2-Replica HA stack**: `voxdesk-a` + `voxdesk-b` sharing authenticated Redis + Caddy sticky load balancer |
| `deploy/cloud-run.yaml` | Cloud Run manifest with `/api/health`, `/api/ready`, 3600s WS timeout, Secret Manager templates, and Memorystore/VPC connector notes before raising `maxScale > 1` |
| `local-voice-engine/` | Working Python FastAPI voice worker (`worker.py`: Silero VAD + Faster Whisper + Ollama + Piper/Kokoro TTS), optional `pipecat_worker.py`, `requirements.txt`, `Dockerfile.local-voice` |
| `scripts/windows-verify.ps1` | Local Windows PowerShell validation script (Docker Redis, real 2-process suite, Java 17+ Emulator, HA restart test) |
| `widget-demo/index.html` + `scripts/serve-widget-demo.mjs` | Separate local cross-origin demo site (`http://localhost:4173`) verifying `/widget.js` |
| `scripts/backup-firestore.sh` | Managed Firestore export & restore instructions |
| `firebase.json` | Firestore rules & Emulator Suite configuration |
| `.env.example` | Complete environment variable template including `REDIS_URL`, `LOCAL_VOICE_ENGINE_URL`, rotation secrets, and safety gates |

## 2. Single-Host Docker Compose (With Redis + Optional Local Voice)

```bash
cp .env.example .env  # Populate GEMINI_API_KEY and strong 32+ char secrets
docker compose -f deploy/docker-compose.yml up -d --build

# Optional: include self-hosted local voice worker + Ollama (GPU host recommended)
docker compose -f deploy/docker-compose.yml --profile local-voice up -d --build
```

> **Windows / Fresh-Checkout Fixes Verified in Source:** `Dockerfile` and `scripts/windows-verify.ps1` now fall back from `npm ci` to `npm install` when `package-lock.json` is absent (this repo uses `bun.lock`); `deploy/docker-compose.yml` exposes `127.0.0.1:6379:6379` for host-side `REAL_REDIS_URL` testing; both Compose files mark `../.env` as `required: false`; and `scripts/windows-verify.ps1` safely checks `docker info`, bootstraps `.env`, stops standalone Redis before starting HA Compose, and polls `/api/ready` for reconnection after `restart redis`.

## 3. High-Availability 2-Replica Compose

```bash
REDIS_PASSWORD="$(openssl rand -hex 24)" docker compose -f deploy/docker-compose.ha.yml up -d --build
```
Confirm both replicas report `store.multiInstanceReady: true` via `/api/ready`.

## 4. Google Cloud Run (Managed Path)

1. Provision secrets in **Google Secret Manager**: `GEMINI_API_KEY`, `WIDGET_SIGNING_SECRET`, `WIDGET_SIGNING_SECRET_PREVIOUS` (optional for rotation), `WEBHOOK_SIGNING_SECRET`, and `REDIS_URL` (Memorystore Redis via Serverless VPC Access connector).
2. Keep `maxScale: 1` **until** `REDIS_URL` is connected and `/api/ready` confirms `store.multiInstanceReady: true`.
3. Keep `TELEPHONY_LIVE_APPROVED=false` and `BILLING_LIVE_APPROVED=false` until external credentials, DND compliance, and legal sign-off are complete.

## 5. Graceful Shutdown, Health & Logging

- **Liveness:** `GET /api/health`
- **Readiness & Diagnostics:** `GET /api/ready` (reports `storeMode`, `redisConnected`, `multiInstanceReady`, active sessions, metrics, telemetry)
- **Voice Engines:** `GET /api/voice-engines/status`
- **Signals:** Handles `SIGTERM` / `SIGINT` cleanly (clears sweeper timer, closes HTTP server, quits Redis client).

## 6. Firestore Backup & Restore

```bash
PROJECT_ID=predictive-torus-h4flp \
DATABASE_ID=ai-studio-cb4b36e7-0531-4764-a2d7-868f2931ea8f \
BUCKET=gs://your-voxdesk-backups \
./scripts/backup-firestore.sh
```
Restore using the printed `gcloud firestore import` command.
