# VoxDesk — Performance & Concurrency Benchmark

**Sources:** `docs/production-audit-report.json` (`tests/production-audit.ts`) & `docs/multi-instance-report.json` (`tests/multi-instance.test.ts`)  
**Runtime:** Node `v22.24.0` · Live Model `gemini-4-live` · TTS Model `gemini-3.8-flash-lite-tts` · `ioredis` TCP distributed state

## 1. Real PCM Audio Latency Probes (`gemini-4-live`)

Each probe synthesized real spoken audio via `gemini-3.8-flash-lite-tts`, resampled WAV → **16kHz PCM16 mono**, streamed paced 100ms chunks (`40 ms` pacing) over `liveAi.live.connect(gemini-4-live)`, sent `audioStreamEnd: true`, and measured end-of-audio → first server audio chunk and turn completion.

| Probe | Language | WS Connect | PCM Sent | End→First Audio | End→Turn Complete | Audio Recv | Output Transcript |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| `english_order_status` | `en-US` | `342 ms` | `107,840 B` | **`487 ms`** | `4,211 ms` | `178,082 B` | *"I can certainly help you track down the status of order 10001 for you."* |
| `hindi_support` | `hi-IN` | `322 ms` | `82,880 B` | **`519 ms`** | `5,120 ms` | `220,800 B` | *"नमस्ते! अपना ऑर्डर स्टेटस चेक करने के लिए कृपया अपना ऑर्डर नंबर बताएं।"* |
| `telugu_support` | `te-IN` | `331 ms` | `89,920 B` | **`552 ms`** | `4,858 ms` | `205,442 B` | *"క్షమించండి, మీ అపాయింట్మెంట్ వివరాలు చూడటానికి మీ వివరాలు తెలపగలరా?"* |

| Metric (`n = 3`) | P50 | P95 | P99 |
| :--- | :---: | :---: | :---: |
| End-of-Audio → First Server Audio Chunk | **`519 ms`** | **`552 ms`** | **`552 ms`** |
| End-of-Audio → Turn Complete | **`4,858 ms`** | **`5,120 ms`** | **`5,120 ms`** |

**Measurement Caveat:** Excludes browser mic capture, client/server VAD end-of-speech wait (`~300–800 ms`), user WAN RTT, and `AudioContext` jitter buffer. `VoicePlayground.tsx` now measures and displays **server chunk latency (`Srv`)** separately from **browser end-of-speech → scheduled audible playback latency (`Play`)**. Physical human mic testing remains **`PENDING`** (`VOICE_TEST_CHECKLIST.md`).

## 2. Two-Process Distributed State Verification (`tests/multi-instance.test.ts`)

Verified **`10 / 10 PASS`** across **2 separate Node.js child processes** (Instance A & Instance B) communicating over real TCP via `ioredis` (supports `REAL_REDIS_URL=redis://127.0.0.1:6379` to bypass the in-test RESP2 server on Windows Docker):

- **Distributed Lock Race (`T5`):** 4 simultaneous booking attempts across A & B targeting the same slot → **`1` winner, `3` blocked**, `backend: redis`.
- **Shared Rate Limiter (`T4`):** Atomic Lua `RATE_LIMIT_LUA` enforces `5 req/min` jointly across A + B (`[true,true,true,true,true,false]`).
- **Cross-Instance Replay Guard (`T3`):** Widget `jti` accepted on A, immediately rejected on B.
- **Shared Spend Cap (`T9`):** Atomic `INCRBYFLOAT` enforces `$0.10` hard cap across A (`$0.06` allowed) and B (`$0.11` blocked).
- **Note:** Sandbox lacks `redis-server` binary; run `REAL_REDIS_URL=redis://127.0.0.1:6379 npx tsx tests/multi-instance.test.ts` on Windows Docker (`scripts/windows-verify.ps1`).

## 3. Telephony Codec Performance
- **G.711 μ-law 8kHz ↔ PCM16 16kHz Roundtrip SNR:** **`18.34 dB`**
- **24kHz PCM16 → 8kHz μ-law 200ms frame size:** Exact **`1,600 bytes`**

## 4. Local Server Concurrency Ramp (5 → 100 Sessions)
> Local registry, lock & cleanup only — does **not** open 100 concurrent external Gemini API streams.

| Concurrent Sessions | Total Wall Time | Throughput (sess/s) | Errors | P50 (ms) | P95 (ms) | P99 (ms) | Heap Delta (MB) |
| :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `5` | `4 ms` | `1,250.0` | `0` | `2.64` | `2.99` | `2.99` | `+0.06` |
| `10` | `4 ms` | `2,500.0` | `0` | `2.60` | `3.92` | `3.92` | `+0.08` |
| `25` | `8 ms` | `3,125.0` | `0` | `4.69` | `7.50` | `7.50` | `+0.14` |
| `50` | `21 ms` | `2,381.0` | `0` | `9.84` | `16.43` | `17.72` | `+0.26` |
| `100` | `47 ms` | `2,127.7` | `0` | `25.00` | `43.94` | `45.34` | `+0.52` |
