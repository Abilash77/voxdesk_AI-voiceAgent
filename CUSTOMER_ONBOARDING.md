# VoxDesk — Commercial Customer Onboarding

Access the interactive wizard inside the dashboard via **Workspace → Setup Wizard** (`src/components/pages/OnboardingPage.tsx`).

## 11-Step Guided Workflow

1. **Register Organization:** Set business name and initial tier (`free_tier`, `starter`, `growth`, `enterprise`).
2. **Select Industry Template:** Choose from 9 commercial templates with pre-tuned prompts, greetings, working hours, escalation rules, and starter KB documents.
3. **Create AI Agent:** Customize agent name, greeting message, and system prompt.
4. **Add Knowledge Base:** Enter initial policy/FAQ document (PDF/TXT/CSV/URL imports also supported in Knowledge Base).
5. **Connect Business Systems (Optional):** Flag Shopify, WooCommerce, Custom REST API, HMS, CRM, Google Calendar, Email, or SMS (demo sandbox stays isolated from live data).
6. **Configure Voice & Language:** Select prebuilt Gemini Live voice and language mode (`auto`, `en`, `hi`, `te`). Default voice engine is `gemini_live`; optional self-hosted `local_engine` can be toggled in **Settings** once deployed.
7. **Test Agent:** Review verified Paid Tier cost guidance (`$0.023/min` linear baseline, `$0.025–$0.055/min` context-adjusted) and complete `VOICE_TEST_CHECKLIST.md` with a physical microphone.
8. **Configure Human Escalation:** Set transfer phone number and mandatory emergency/dispute escalation rules.
9. **Generate Website Widget:** Optionally create an embeddable voice button protected by domain allowlists (`:port`-aware) and single-use 5-minute HMAC `jti` tokens.
10. **Connect Phone Number (Optional):** Select Twilio, Exotel, or SIP trunking (live dialing stays disabled until server credentials and `TELEPHONY_LIVE_APPROVED=true`).
11. **Publish Agent:** Persists organization, agent (`status: 'published'`), KB document, optional widget, and marks workspace onboarding complete.

## Pre-Pilot Checklist for Each Tenant
- Confirm Google AI Studio / Vertex AI **Paid Tier billing + DPA** before enabling real customer/patient calls.
- Verify tenant monthly hard spending cap in **Team & Billing** (enforced across replicas via Redis `INCRBYFLOAT`).
- Complete at least EN, HI, or TE test calls from `VOICE_TEST_CHECKLIST.md` and note both `Srv` and `Play` latency.
- Verify website widget loading on a separate origin: run `node scripts/serve-widget-demo.mjs` and open `http://localhost:4173/?voxdesk=http://localhost:3000&widgetId=YOUR_ID`.
- Verify `slot_locks` transactional double-booking prevention in two browser tabs for hospital tenants.

## 9 Included Industry Templates (`src/data/industryTemplates.ts`)
1. E-commerce · 2. Hospitals · 3. Dental Clinics · 4. Real Estate · 5. Home Services · 6. Restaurants · 7. Hotels · 8. Educational Institutions · 9. General Customer Support.
