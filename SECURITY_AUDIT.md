# VoxDesk — Enterprise Security Audit

**Audit Date:** 2026-12-21  
**Automated Security Checks:** `14 / 14 PASS` (`tests/production-audit.ts`) + `10 / 10 PASS` (`tests/multi-instance.test.ts`)  
**Firestore Emulator Execution Status:** **BLOCKED** *(Java JRE/JDK is not installed in this sandbox container)*

## 1. Security Controls Verified

| Control | Implementation | Verification Result |
| :--- | :--- | :--- |
| Cross-instance widget `jti` replay protection | Redis `SET NX EX` via `stateStore.consumeNonceAsync` (`verifyWidgetTokenDistributed`) | **PASS** — `T3`: accepted on Instance A, rejected on Instance B |
| Widget token expiry, HMAC & secret rotation | 5-min TTL, timing-safe HMAC-SHA256, `WIDGET_SIGNING_SECRET_PREVIOUS` keyring | **PASS** — expired, tampered & rotated tokens verified |
| Distributed API key hashing, expiry & revocation | SHA-256 hash only + Redis `apikey_rev` flag (`verifyApiKeyDistributed`) | **PASS** — `T7`: revoked on Instance A immediately rejected on Instance B |
| Distributed per-IP & per-org rate limiting | Atomic Redis Lua fixed-window script (`RATE_LIMIT_LUA`) + org limiter | **PASS** — `T4`: 5 req/min enforced jointly across Instance A + B |
| Domain allowlist (`:port` bug fixed) | `isDomainAuthorized` strips scheme, path, **and `:port`** | **PASS** — `T10` regression check passed |
| DNS-rebinding-safe SSRF protection | `safePublicGet` / `safePublicPost` pin resolved IP, block RFC1918/loopback/metadata/3xx redirects | **PASS** — `127.0.0.1`, `169.254.169.254`, `10.1.2.3` blocked |
| Firestore tenant isolation + transactional locks | Owner-verified `users/{uid}/...` rules extended with `slot_locks`, `idempotency`, and `voiceEngine` allowlist | **Rules Updated & Deployed** *(Emulator run pending Java 17+)* |
| Prompt-injection detection & PII redaction | Regex scanner flags overrides; redacts 13–19 digit cards, OTP, PIN, CVV before commit/summary | **PASS** |
| Telephony & billing webhook HMAC signing | Twilio HMAC-SHA1, Exotel HMAC-SHA256, Razorpay HMAC-SHA256, Stripe timestamped HMAC-SHA256 | **PASS** |
| Distributed spending hard caps | Redis `INCRBYFLOAT` + shared cap enforced pre-stream in `/ws/live` | **PASS** — `T9` |
| Security headers & secret hygiene | `nosniff`, `SAMEORIGIN`, `strict-origin-when-cross-origin`, `microphone=(self)`; zero client API key UI | **Active** |

## 2. Vulnerabilities / Bugs Found & Fixed in This Audit

1. **Fixed (`server/store.ts` — High):** `multiInstanceReady` falsely returned `true` when `REDIS_URL` was set even with no Redis client connected. Now strictly requires real `ioredis` connection + `PING === 'PONG'`.
2. **Fixed (`server/security.ts` — Medium):** `isDomainAuthorized` failed to strip `:port` from entries in `allowedDomains` (e.g., `https://clinic.example.com:8443/app`). Added `.replace(/:\d+$/, '')`.
3. **Fixed (`server/tools.ts` — High):** Replaced process-local `withResourceLock` with distributed `stateStore.withDistributedLock` for appointments and order mutations.
4. **Fixed (`src/lib/firestoreStore.ts` — High):** Upgraded `saveAppointmentDoc` to real Firestore `runTransaction` using `slot_locks` and added `applyOrderMutationTransactional` using `idempotency` records.
5. **Fixed (`server/billing.ts` — High):** Added Redis-backed distributed spend tracking (`INCRBYFLOAT`) and hard-cap enforcement so caps cannot be bypassed across replicas.
6. **Fixed (`firestore.rules` — Medium):** Added `slot_locks`, `idempotency`, and `voiceEngine` field validation & allowlists.

## 3. Honest Remaining Gaps

1. **Firestore Rules Emulator Blocked Locally:** `java`/`javac` is absent from this non-root Linux container. `tests/firestore-rules.test.ts` has been upgraded from a placeholder to a **real 13-assertion `@firebase/rules-unit-testing` suite** (covering cross-tenant isolation, email verification, `ownerId` immutability, default-deny, `voiceEngine` enum, `slot_locks`, `idempotency`, and dataset shards). When run here without Emulator it honestly exits `2` (`BLOCKED`). Run on Windows/CI with Java 17+:
   ```powershell
   npm i -D --no-save @firebase/rules-unit-testing
   firebase emulators:exec --only firestore "npx tsx tests/firestore-rules.test.ts"
   ```
2. **Audit Log Persistence:** `auditEvents` remains an in-memory 1,000-event ring buffer per instance. Forward structured JSON logs from stdout to Cloud Logging / SIEM for durable multi-instance audit retention.
3. **Free-Tier Privacy Risk:** Google AI Studio Free Tier is for synthetic prototyping only. Upgrade to Paid Tier billing + DPA before real customer or patient PII.
4. **External Pentest:** No third-party penetration test / DAST scan has been performed against a live public production hostname.
