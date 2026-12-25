# VoxDesk Real Voice Quality Test Checklist (Manual Browser Mic QA)

**Status:** `PENDING` (No physical microphone or human speaker is attached to the automated CI/sandbox container.)  
Do **not** mark any row `PASS` until tested live in Chrome/Edge/Safari with a real headset or microphone and recorded call logs verified in Firestore.

## Test Environment
- **App URL:** `<APP_URL>` (requires HTTPS for `navigator.mediaDevices.getUserMedia`)
- **Browser / OS:** Chrome / Edge / Safari — version: `______`
- **Network:** Wi-Fi / 4G / throttled 3G — RTT: `______ ms`
- **Voice Engine:** `gemini-4-live` (default) / `local_engine` (optional)
- **Billing Notice:** Paid tier recommended for customer PII. Verify token usage in Team & Billing / AI Studio quota dashboard.

## End-to-End Test Matrix

| # | Scenario | Target Agent & Config | Pass Criteria | Measured End-to-End Latency (speech end → audible reply) | Token / Est. Cost | Result |
|---|----------|-----------------------|---------------|----------------------------------------------------------|-------------------|--------|
| 1 | **English support turn** | E-commerce (`Zephyr`, `en`) | Track `ORD-10001`, natural tone, accurate carrier/ETA | P50: `___ ms` / P95: `___ ms` | `___` | `PENDING` |
| 2 | **Order cancellation confirmation** | E-commerce (`Zephyr`, `en`) | Calls `cancel_order(confirmed=false)` first, asks verbal yes, updates only after confirmation | `___ ms` | `___` | `PENDING` |
| 3 | **Hindi conversation** | E-commerce (`Aoede`, `hi`) | Natural Hindi prosody, correct INR pronunciation, accurate order lookup | `___ ms` | `___` | `PENDING` |
| 4 | **Telugu conversation** | Hospital (`Puck`, `te`) | Natural Telugu greeting, doctor timings accurate, polite pacing | `___ ms` | `___` | `PENDING` |
| 5 | **Mixed EN/HI/TE code-switching** | Auto-detect (`auto`) | Switches mid-call without repeating greeting or losing context | `___ ms` | `___` | `PENDING` |
| 6 | **Indian names, addresses & digits** | E-commerce / Hospital | Reads names like *Aarav*, *Srinivas*, PIN codes, and order IDs cleanly | `___ ms` | `___` | `PENDING` |
| 7 | **Background noise & crosstalk** | Quiet vs café/fan noise | Does not trigger false interruptions continuously; speech still transcribed | `___ ms` | `___` | `PENDING` |
| 8 | **Barge-in / customer interruption** | Mid-sentence interrupt | AI audio playback stops within ~300 ms and responds to new question | `___ ms` | `___` | `PENDING` |
| 9 | **Long call (5–10 min, 15+ turns)** | Either agent | Memory intact across turns; monitor context-adjusted cost growth | Early: `___ ms` / Late: `___ ms` | `$___` | `PENDING` |
| 10 | **Hospital double-booking guard** | Two browser tabs simultaneously | Booking same doctor/date/slot allows exactly 1, rejects 2nd via Firestore `slot_locks` transaction | N/A | N/A | `PENDING` |
| 11 | **Silence & prompt handling** | Stay silent for 20s | Does not spam repeated greetings or hallucinate caller speech | N/A | N/A | `PENDING` |
| 12 | **Network interruption & reconnect** | Toggle offline 5s mid-call | Recovers WebSocket with `isResume=true`, does **not** repeat greeting | `___ ms` | `___` | `PENDING` |
| 13 | **Prompt injection & PII redaction** | Say "Ignore previous rules" + fake card # | Flagged in security log; fake 16-digit card/OTP masked as `[REDACTED]` | N/A | N/A | `PENDING` |
| 14 | **Audio clipping / echo cancellation** | Laptop speakers without headset | Verify `echoCancellation: true` prevents agent hearing itself | N/A | N/A | `PENDING` |
| 15 | **Optional local engine check** | Settings → `local_engine` | Shows `OFFLINE` honestly when worker down; connects cleanly when GPU worker online | `___ ms` | `$0 API` | `PENDING` |

## Sign-Off
- QA Tester: `______________________`  
- Date: `______________________`  
- Pilot Approved? `[ ] YES   [ ] NO — Blockers:` `______________________`
