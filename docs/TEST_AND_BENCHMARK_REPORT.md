# VoxDesk Automated Test & Latency Benchmark Report

**Generated**: 2026-12-21T16:38:26.527Z  
**Runner**: `npx tsx tests/voxdesk-eval.ts`  
**Raw Artifact**: `docs/test-report.json` (served live via `GET /api/qa/report` in **QA & Security**)

## Summary Metrics (Real Measured Outputs)
- **Total Scenarios Executed**: **102**
- **Passed**: **102**
- **Failed**: **0**
- **Completion Rate**: **100.0%**
- **Tool Accuracy (E-commerce)**: **100.0%**
- **Booking Accuracy & Race Safety (Hospital)**: **100.0%**

## Category Breakdown
| Category | Passed / Total | Coverage |
| --- | :---: | --- |
| E-commerce | 31 / 31 | Valid/invalid order tracking, search, budget recommendations, confirmation gates, shipped-order cancel block, concurrent cancel mutex, duplicate return block, refunds, tickets, transfer, tool allowlist |
| Hospital | 28 / 28 | 10 departments, doctor availability, confirmation gates, 5-way concurrent duplicate-slot race test (1 winner, 4 blocked), 10 distinct bookings, reschedule, cancel & duplicate cancel block, diagnostics, insurance, escalation, safety prompt rules |
| Multilingual & Recovery | 10 / 10 | EN, HI/Hinglish, TE/Teluglish, Auto-detect, session-recovery no-repeat-greeting rule, prior context injection, Indian names/PINs/Rupee pronunciation, interruption & conciseness directives |
| Security & Privacy | 32 / 32 | Cross-tenant KB isolation, 8 prompt-injection detections + 2 benign controls, 5 PII redactions (card, OTP, PIN, CVV, password), 8 SSRF IP/localhost blocks, HMAC widget token verify/expiry/tamper, domain allowlist, SHA-256 API key hash, HMAC webhook signature, sliding-window rate limiter |
| Live Voice Probe | 1 / 1 | End-to-end `gemini-4-live` WebSocket audio generation |

## Real Gemini Live Latency Benchmark (`gemini-4-live`, `v1beta`)
- **WebSocket Open**: `51 ms`
- **First Audio Chunk**: `776 ms`
- **Full Turn Complete**: `3,503 ms`
- **Audio Payload Received**: `174,084 bytes` (base64 24kHz PCM)
- **Reference Cost Estimate**: `$0.008 / min` (free-tier compatible; actual billed cost `$0` on free tier)

> Note: Single-turn live latency reflects server-to-Gemini round-trip under current network conditions. Browser-to-browser microphone calls add local microphone buffering (~128–256 ms) and client network RTT.
