# VoxDesk — REST & WebSocket API Documentation

All protected endpoints require `Authorization: Bearer <Firebase_ID_Token>`. Per-organization rate limit: `180 req/min/org` (plus distributed Redis Lua per-IP limits when `REDIS_URL` is connected). Every `/api/*` response includes an `X-Request-Id` correlation header.

## Health, Readiness, Models & Voice Engines

| Method | Path | Auth | Description |
| :--- | :--- | :---: | :--- |
| `GET` | `/api/health` | Public | Lightweight liveness check, active model IDs, verified `$0.023/min` linear ref cost, `multiInstanceReady`, telephony & billing gate flags. |
| `GET` | `/api/ready` | Public | Readiness probe returning `stateStore` diagnostics (`storeMode`, `redisConnected`, `multiInstanceReady`, `redisLastError`), memory MB, operational counters & gates. |
| `GET` | `/api/models` | Public | Verified Gemini model registry with official token pricing and Free Tier privacy warning. |
| `GET` | `/api/voice-engines/status` | Public | Compares `gemini_live` (default) vs optional `local_engine` and live-probes `LOCAL_VOICE_ENGINE_URL/health` (honestly returns `unconfigured`/`offline` if unreachable). |
| `GET` | `/api/voices` | Public | Live API `/voices` catalog with curated fallback presets. |
| `POST` | `/api/voices/preview` | Bearer | Generates real `audio/wav` voice sample via `gemini-3.8-flash-lite-tts`. |

## AI Workflows & Knowledge Base

| Method | Path | Auth | Description |
| :--- | :--- | :---: | :--- |
| `POST` | `/api/call-summary` | Bearer | Structured JSON summary, sentiment, resolution, and detected language (PII-redacted input). |
| `POST` | `/api/kb/extract-file` | Bearer | Extracts text from uploaded PDF/TXT/CSV/MD (max 5 MB, in-memory). |
| `POST` | `/api/kb/fetch-url` | Bearer | SSRF-guarded, DNS-pinned public URL content extractor (blocks private IPs & redirects). |
| `POST` | `/api/webhooks/test` | Bearer | SSRF-guarded outbound POST signed with `X-VoxDesk-Signature: sha256=...`. |

## Public Website Widget

| Method | Path | Auth | Description |
| :--- | :--- | :---: | :--- |
| `POST` | `/api/widget/register` | Bearer | Syncs tenant widget configs and agent snapshots to Redis/local registry. |
| `POST` | `/api/widget/session` | Public (Domain Allowlist) | Mints a single-use 5-minute HMAC-SHA256 token containing a `jti` replay nonce (Redis `SET NX EX` enforced across replicas). |
| `GET` | `/widget.js` | Public | Embeddable floating voice assistant script (`200 OK`, verified with `widget-demo/index.html` via `scripts/serve-widget-demo.mjs` on port `4173`). |

## Developer API Keys & Audit Logs

| Method | Path | Auth | Description |
| :--- | :--- | :---: | :--- |
| `POST` | `/api/developer/keys` | Bearer | Generates `vxd_live_...` key (shown once), stores SHA-256 hash + `expiresAt` in Redis/local registry. |
| `DELETE` | `/api/developer/keys/:keyId` | Bearer | Revokes API key across Redis (`apikey_rev:*`) & local memory; records audit event. |
| `GET` | `/api/developer/verify` | `X-API-Key` / Bearer | Validates key format, hash, cross-instance revocation, and expiration. |
| `GET` | `/api/audit-logs?limit=50` | Bearer | Returns tenant-scoped security audit events. |

## Telephony (Gated Off Unless Approved)

| Method | Path | Auth | Description |
| :--- | :--- | :---: | :--- |
| `GET` | `/api/telephony/status` | Public | Credential status, `liveCallingEnabled`, codecs, and signature schemes. |
| `GET / POST` | `/api/telephony/opt-outs` | Bearer | List or add phone numbers to tenant DND suppression registry. |
| `DELETE` | `/api/telephony/opt-outs/:phone` | Bearer | Remove a number from the DND suppression registry. |
| `GET / POST` | `/api/telephony/numbers` | Bearer | Manage inbound phone number assignments. |
| `POST` | `/api/telephony/outbound` | Bearer | Queues consent-verified, DND-checked, idempotent outbound call job. |
| `POST` | `/api/telephony/twilio/voice` | `X-Twilio-Signature` | TwiML webhook (HMAC-SHA1 verified when configured). |
| `POST` | `/api/telephony/twilio/status` | `X-Twilio-Signature` | Twilio call status callback. |
| `POST` | `/api/telephony/exotel/webhook` | `X-Exotel-Signature` | Exotel webhook (HMAC-SHA256 verified when configured). |

## Usage & Billing (Live Payments Disabled by Default)

| Method | Path | Auth | Description |
| :--- | :--- | :---: | :--- |
| `GET` | `/api/billing/plans` | Public | Lists subscription plans, verified Gemini rates, and billing gate status. |
| `GET` | `/api/billing/usage` | Bearer | Returns current month usage meter & distributed Redis spending cap status. |
| `POST` | `/api/billing/limits` | Bearer | Updates `monthlyHardCapUsd`, `alertThresholdPct`, or `planId` (synced to Redis). |
| `POST` | `/api/billing/razorpay/webhook` | `X-Razorpay-Signature` | Returns `503` when disabled; HMAC-SHA256 verified when live. |
| `POST` | `/api/billing/stripe/webhook` | `Stripe-Signature` | Returns `503` when disabled; timestamped HMAC-SHA256 verified when live. |

## QA Reports & WebSockets

| Endpoint | Description |
| :--- | :--- |
| `GET /api/qa/report` | Returns `docs/test-report.json` (`102/102` legacy functional suite). |
| `GET /api/qa/production-audit` | Returns `docs/production-audit-report.json` (`25/25` production audit + EN/HI/TE PCM probes). |
| `WSS /ws/live` | Bidirectional 16kHz PCM in / 24kHz PCM out voice session. Supports `voiceEngine: 'gemini_live'` (default) or optional `'local_engine'` proxy. Enforces distributed `jti` replay protection, Redis rate limit, Redis hard cap, 30s ping/pong heartbeat, and distributed mutex-locked tool calling. |
| `WSS /ws/live-monitor` | Authenticated live-call monitor channel broadcasting shared sessions across instances. |
