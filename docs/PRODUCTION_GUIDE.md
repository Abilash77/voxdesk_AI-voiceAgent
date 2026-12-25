# VoxDesk Production Deployment Guide

## Architecture
- **Frontend**: React 19 + TypeScript + Tailwind CSS v4 (Vite build -> `dist/`).
- **Backend**: Node.js 22 Express + `ws` WebSocket server (`server.ts` -> `dist/server.js`), serving HTTP and WebSocket upgrades (`/ws/live`, `/ws/live-monitor`) on port `3000`.
- **Voice & AI Models (Free-Tier Compatible)**:
  - `gemini-4-live` (`v1beta` Live API) — bidirectional 16kHz input / 24kHz output PCM voice + function calling.
  - `gemini-3.8-flash-lite-tts` (`v1beta` Interactions API) — voice previews returning WAV (`audio/wav`).
  - `gemini-helium` (Interactions API) — call summaries and PDF text extraction.
- **Persistence & Auth**: Firebase Auth (Google) + Firestore (`users/{uid}/...` strict tenant isolation, RS256 JWKS server-side ID token verification).

## Required Environment Variables
Set these in your hosting environment (Cloud Run Secrets / Docker env — never commit real values):
- `GEMINI_API_KEY` — required for Live voice, TTS previews, summaries, and PDF extraction.
- `APP_URL` — public HTTPS origin URL.
- `WIDGET_SIGNING_SECRET` — recommended 32+ char random secret so widget HMAC tokens remain valid across server restarts and replicas.
- `WEBHOOK_SIGNING_SECRET` — recommended 32+ char random secret for `X-VoxDesk-Signature` verification.

## Optional Telephony Setup (Disabled by Default)
Live PSTN calling remains gated off unless credentials are provided on the server:
- Twilio: `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN` -> point inbound voice webhook to `POST /api/telephony/twilio/voice`.
- Exotel: `EXOTEL_API_KEY`, `EXOTEL_API_TOKEN`.
- SIP Trunk: `SIP_TRUNK_HOST`, `SIP_TRUNK_USERNAME`, `SIP_TRUNK_PASSWORD`.

## Docker Build & Run
```bash
docker build -t voxdesk:latest .
docker run -p 3000:3000 -e GEMINI_API_KEY=... -e WIDGET_SIGNING_SECRET=... voxdesk:latest
```

## Public Website Voice Widget
Embed on any authorized domain:
```html
<script src="https://YOUR_DOMAIN/widget.js" data-widget-id="YOUR_WIDGET_ID" data-label="Talk to Support" data-color="#2563EB" async></script>
```
Authorize the host domain in **Voice Widget** inside the dashboard. Callers receive a 5-minute HMAC-SHA256 session token and never need an admin login.

## Known Limitations
- Because Starter Tier Firebase projects omit server IAM for `firebase-admin`, live Firestore mutations during calls are pushed to the authenticated browser client over WebSocket (`db:mutation`). Public widget calls therefore operate in safe read/KB/ticket mode without directly mutating orders or appointments.
- The in-memory widget registry (`widgetRegistry`) and rate limiter buckets reset on server restart unless backed by Redis or an external datastore in multi-replica deployments.
- Outbound telephony calls remain in `awaiting_credentials` state until real Twilio/Exotel/SIP credentials and verified public webhook endpoints are configured.
