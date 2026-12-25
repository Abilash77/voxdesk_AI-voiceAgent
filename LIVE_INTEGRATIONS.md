# VoxDesk — Live Integrations, Voice Engines & Telephony Status

**Safety Gate Rule:** Live PSTN outbound calling and live payment collection remain **STRICTLY DISABLED** until both valid server-side provider credentials **and** explicit approval flags (`TELEPHONY_LIVE_APPROVED=true`, `BILLING_LIVE_APPROVED=true`) are configured.

## 1. Voice Engine Providers (`server/localVoiceEngine.ts` + `/api/voice-engines/status`)

| Engine | Pipeline | Default | Status | Notes |
| :--- | :--- | :---: | :--- | :--- |
| **Gemini Live** (`gemini_live`) | `gemini-4-live` native speech-to-speech WS | **Yes** | **Live and verified** | Lowest latency, zero GPU ops, full EN/HI/TE code-switching. Paid Tier + DPA required for PII. |
| **Local Self-Hosted Worker** (`local_engine`) | Silero VAD + Faster Whisper + Ollama + Piper/Kokoro TTS (`worker.py`) & optional Pipecat runner (`pipecat_worker.py`) | No | **Implemented (`py_compile` OK) / Offline in sandbox** | Full WebSocket VAD/STT/LLM/TTS code ready; live inference requires `pip install -r requirements.txt`, Ollama, and voice model checkpoint (GPU recommended). Probe honestly returns `unconfigured`/`offline` when unreachable. |

## 2. Gemini AI Models (Verified Live)

| Model | Role | Endpoint | Status |
| :--- | :--- | :--- | :--- |
| `gemini-4-live` | Real-time bidirectional voice & tool calling | `v1beta` Live API | **Live and verified** |
| `gemini-3.8-flash-lite-tts` | Voice preview & audio synthesis | `v1beta` Interactions API | **Live and verified** |
| `gemini-helium` | Call summaries & PDF extraction | Interactions API | **Live and verified** |

## 3. Telephony Adapters (`server/telephony.ts`)

| Provider | Capabilities | Required Env Vars | Live Status |
| :--- | :--- | :--- | :--- |
| **Twilio Voice** | Inbound TwiML webhook, `X-Twilio-Signature` HMAC-SHA1 verification, status callback, μ-law ↔ PCM16 transcoding | `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TELEPHONY_LIVE_APPROVED=true` | **Disabled (awaiting credentials & approval)** |
| **Exotel India** | Webhook HMAC-SHA256 verification, μ-law ↔ PCM16 transcoding, India E.164 normalization | `EXOTEL_API_KEY`, `EXOTEL_API_TOKEN`, `EXOTEL_SID`, `TELEPHONY_LIVE_APPROVED=true` | **Disabled (awaiting credentials & approval)** |
| **SIP Trunking** | Phone number inventory, codec transcoding (`G.711 PCMU 8kHz ↔ PCM16 16/24kHz`) | `SIP_TRUNK_HOST`, `SIP_TRUNK_USERNAME`, `SIP_TRUNK_PASSWORD`, `TELEPHONY_LIVE_APPROVED=true` | **Disabled (awaiting credentials & approval)** |

Built-in safeguards: server-side DND/opt-out suppression, explicit consent gate (`403 blocked_no_consent`), idempotency keys, exponential retry, and recording disclosure TwiML.

## 4. Payment Gateways (`server/billing.ts`)

| Provider | Capabilities | Required Env Vars | Live Status |
| :--- | :--- | :--- | :--- |
| **Razorpay** | HMAC-SHA256 webhook verification (`POST /api/billing/razorpay/webhook`) | `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `BILLING_LIVE_APPROVED=true` | **Disabled (returns 503)** |
| **Stripe** | Timestamped HMAC-SHA256 `Stripe-Signature` verification (`POST /api/billing/stripe/webhook`) | `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `BILLING_LIVE_APPROVED=true` | **Disabled (returns 503)** |

## 5. Business System Integrations

| Category | Systems | Status |
| :--- | :--- | :--- |
| E-commerce | Shopify, WooCommerce | Configurable forms & validation; **Requires external credentials** |
| Healthcare | Hospital Management Systems (HMS) | Configurable adapter; **Requires external credentials** (synthetic demo DB isolated) |
| Custom APIs | Custom REST APIs & signed outbound webhooks | SSRF-guarded HMAC-SHA256 delivery live via `/api/webhooks/test` |
| CRM / Calendar / Messaging | CRM, Google Calendar, Email, SMS | Configurable metadata; **Requires external credentials** |
