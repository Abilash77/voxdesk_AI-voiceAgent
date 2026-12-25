# VoxDesk Security & Privacy Audit Report

**Audit Date**: 2026-12-21  
**Scope**: Express/WebSocket backend (`server.ts`, `server/*.ts`), Firestore rules (`firestore.rules`), Frontend (`src/`), Public Voice Widget (`public/widget.js`).

## Verified Safeguards
1. **Cross-Tenant Isolation (Firestore & KB)**: All tenant data is scoped under `users/{ownerId}/...` with deployed Firestore rules requiring `isVerifiedOwner(ownerId)`. Knowledge Base search (`server/tools.ts`) strictly skips any document whose `ownerId` does not match the caller's verified `ctx.ownerId`.
2. **Server-Side Auth & Unauthorized WebSocket Prevention**: `/api/*` mutation endpoints require verified RS256 Firebase ID tokens (`server/auth.ts`). `/ws/live` accepts only a verified Firebase ID token OR a valid, unexpired 5-minute HMAC-SHA256 public widget token (`verifyWidgetToken`). Public widget tokens are restricted to safe read/KB/ticket tools and cannot accept caller-supplied tenant snapshots.
3. **Race-Condition Prevention**: `withResourceLock` in `server/security.ts` (fixed idle-cleanup leak) serializes concurrent `book_appointment`, `reschedule_appointment`, `cancel_order`, and `request_return_or_replacement` executions per tenant + resource key. Verified by a 5-way concurrent slot booking test (1 winner, 4 blocked).
4. **SSRF & DNS Rebinding Protection**: `safePublicGet` and `safePublicPost` validate URLs, reject `localhost`/`.local`/`.internal`, block loopback/RFC1918/CGNAT/link-local/metadata/IPv6 private IPs, pin the resolved IP in the Node HTTP/HTTPS `lookup` hook, refuse 3xx redirects, enforce size caps, and time out after 6–8 seconds.
5. **Prompt Injection & PII Redaction**: Untrusted FAQs/KB are wrapped in `<verified_faqs>` / `<verified_knowledge_base>` delimiters with explicit data-only rules. `detectPromptInjection` flags common override attempts; `redactSensitiveInput` masks 13–19 digit card numbers, OTPs, PINs, CVVs, and passwords before committing transcripts or generating summaries.
6. **Public Widget Abuse Controls**: Authorized domain allowlist verification (`isDomainAuthorized`), sliding-window per-IP rate limiting (`checkRateLimit`), short-lived HMAC tokens, and microphone-consent gate.
7. **API Key Hygiene & Webhook Signing**: Developer API keys (`vxd_live_...`) are shown once at creation; only their SHA-256 hash (`keyHash`) and prefix are stored. Outbound webhooks carry `X-VoxDesk-Signature` HMAC-SHA256 headers. `GEMINI_API_KEY` stays strictly server-side.
8. **Healthcare Safety & Privacy**: Hospital system prompt prohibits diagnosis, prescriptions, and treatment advice, enforces configurable local emergency numbers (`108 / 112 / 911`), and explicitly scopes records to synthetic patient data.
9. **GDPR / DPDP Data Deletion**: `SettingsPage` provides one-click permanent deletion of recorded calls, appointments, tickets, and uploaded KB docs.

## Residual Risks & Recommendations Before Broad Launch
- Replace in-memory `rateBuckets` and `widgetRegistry` with Redis/shared KV if scaling to multiple server replicas.
- Always set strong `WIDGET_SIGNING_SECRET` and `WEBHOOK_SIGNING_SECRET` environment variables in production (otherwise ephemeral random keys rotate on restart).
- Review `firestore.rules` before opening access to external enterprise customers or integrating live patient/customer PII.
- Enable Twilio webhook signature validation (`X-Twilio-Signature`) once `TWILIO_AUTH_TOKEN` is provisioned for live PSTN traffic.
