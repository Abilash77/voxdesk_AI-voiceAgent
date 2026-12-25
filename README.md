# VoxDesk AI Voice Agent

**[Open the live dashboard demo](https://abilash77.github.io/voxdesk_AI-voiceAgent/)**

The GitHub Pages demo uses sample data. Live voice and authenticated workspaces require the Node server.

VoxDesk is a workspace for configuring AI voice agents, trying them in a voice playground, reviewing call activity, and embedding a voice widget. It includes e-commerce and hospital workflow templates, plus optional telephony and billing integrations.

The dashboard uses React, TypeScript, Vite and Tailwind CSS. Express handles HTTP and WebSocket traffic. Firebase provides Google sign-in and Firestore storage. Gemini Live provides hosted voice sessions, and Redis supports shared session state. The optional self-hosted voice worker is written in Python.

## Local setup

1. Install Node.js 24.12 or later and run `npm ci`.
2. Copy `.env.example` to `.env` and supply your server-side Gemini key.
3. Place your Firebase web app configuration in `firebase-applet-config.json` (see `firebase-applet-config.example.json`). Enable Google sign-in and authorize your local and hosted domains. Set the matching Firestore database ID and deploy `firestore.rules` to that database.
4. Run `npm run dev` and open http://localhost:3000. Allow microphone access to test voice.

Run `npm run lint` to type-check and `npm run build` to create the production bundle. Set `NODE_ENV=production` before running `npm start`. Check `/api/health` and `/api/ready` after startup.

## Deployment

Use a Node.js host that supports persistent WebSocket connections. Supply the Firebase web config at build time and set `FIREBASE_PROJECT_ID` at runtime if the host does not include the config file. Store server credentials in the host's secret manager. See [deployment and operations](DEPLOYMENT_GUIDE.md) and the [voice test checklist](VOICE_TEST_CHECKLIST.md).

Render can deploy this repository using its included Blueprint. Enter the Firebase web configuration JSON as FIREBASE_WEB_CONFIG and the Gemini key as GEMINI_API_KEY in the Render dashboard. Add the deployed hostname to Firebase Authentication authorized domains.
