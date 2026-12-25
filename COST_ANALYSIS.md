# VoxDesk — Verified Cost Analysis & Engine Comparison

**Correction Notice:** The legacy `$0.008 / minute` estimate understated actual Gemini 4 Live paid pricing by **~3x–6x** and has been replaced throughout the codebase.

## 1. Official Gemini Model Pricing (Paid Tier Reference)

| Model | Input Rate | Output Rate | Estimated Cost Impact |
| :--- | :--- | :--- | :--- |
| **`gemini-4-live`** | Audio: `$3.00 / 1M tokens` (~`$0.005/min`)<br>Text: `$0.75 / 1M tokens` | Audio: `$12.00 / 1M tokens` (~`$0.018/min`)<br>Text: `$4.50 / 1M tokens` | **Linear baseline: `~$0.023 / min`**<br>**Long multi-turn calls (`>3 min`): `~$0.025–$0.055 / min`** due to context rebilling |
| **`gemini-3.8-flash-lite-tts`** | Text: `$0.50 / 1M tokens` | Audio: `$6.00 / 1M tokens` | Voice previews only (fractions of a cent per clip) |
| **`gemini-helium`** | Text: `$1.50 / 1M tokens` | Text: `$7.50 / 1M tokens` | Post-call JSON summaries & PDF text extraction |

### Free Tier Privacy Caveat
Google AI Studio Free Tier is suitable for synthetic prototyping only (`$0` cost). **Do NOT process real customer or patient PII on Free Tier** — upgrade to Paid Tier billing with a DPA before commercial launch.

## 2. Gemini Live vs. Optional Self-Hosted Open-Source Engine

| Dimension | Gemini Live (`gemini_live`, Default) | Self-Hosted Local Engine (`local_engine`, Optional) |
| :--- | :--- | :--- |
| API Token Cost | `~$0.023–$0.055 / min` (Paid Tier) | `$0` API token cost |
| Infra / GPU Cost | Minimal (`1 vCPU / 1 GB RAM` Cloud Run) | Dedicated GPU host recommended (NVIDIA T4/L4, 16 GB+ RAM; `~$0.008–$0.04/min` amortized at steady load) |
| Latency | P50 `519 ms` / P95 `552 ms` (server chunk-end probe) | Depends heavily on GPU, Whisper model size & Ollama quantization |
| Multilingual (EN/HI/TE) | Native speech-to-speech + strong Telugu/Hindi prosody | Whisper/Piper English & Hindi workable; Telugu prosody noticeably weaker |
| Data Residency | Google Cloud API (Paid Tier DPA) | Strictly private VPC / on-prem |

## 3. Example Unit Economics (Gemini Live Paid Tier, Excl. Taxes)

| Call Duration | AI Linear Baseline | AI Context-Adjusted | Optional PSTN (Est.) | Total Est. COGS |
| :---: | :---: | :---: | :---: | :---: |
| `1 min` | `$0.0230` | `$0.0230` | `~$0.0150` | `~$0.0380` |
| `3 min` | `$0.0690` | `$0.0863` | `~$0.0450` | `~$0.1313` |
| `5 min` | `$0.1150` | `$0.1840` | `~$0.0750` | `~$0.2590` |
| `10 min` | `$0.2300` | `$0.3680` | `~$0.1500` | `~$0.5180` |

## 4. Distributed Spending Guardrails (`server/billing.ts`)

- **Atomic Multi-Instance Metering:** Uses Redis `INCRBYFLOAT` (`stateStore.addSpendUsdAsync`) so concurrent calls across multiple replicas cannot bypass a tenant's monthly cap.
- **Hard Cap Enforcement:** `checkSpendingCapAsync(ownerId)` blocks new `/ws/live` Gemini Live calls with `SPENDING_CAP_REACHED` once the configured cap is hit.
- **Subscription Plans:** Free Sandbox (`$0`), Starter (`$49/mo`), Growth (`$199/mo`), Enterprise (`$699/mo`).
- **Payment Gate:** Razorpay & Stripe webhooks remain strictly disabled (`503`) until `BILLING_LIVE_APPROVED=true`.
- **Zero Auto-Activation:** Gemini Live remains default (`gemini_live`); paid billing, live telephony, and external APIs are never activated automatically.
