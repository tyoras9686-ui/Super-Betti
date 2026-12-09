# Super Betti

Free-to-play Indian Cricket, Share Market, Spin & Win, Aviator, and Mines platform built with a Manifold-inspired React + Tailwind UI, Node.js + WebSocket + SQLite backend, Native Kotlin Jetpack Compose Android app, and Firebase Hosting/Firestore/Storage configuration.

## Structure
- `arena/` — Node.js + Express + WebSocket + SQLite backend and React + Vite + Tailwind frontend (`npm install && npm run build && npm start`)
- `kotlin-android/` — Native Kotlin Jetpack Compose Android app (`:app:assembleDebug` -> `app-debug.apk`)
- `firebase/` — Cloud Firestore & Firebase Storage security rules (`firestore.rules`, `storage.rules`)
- `firebase.json`, `.firebaserc` — Firebase Hosting + Rules deployment config (`super-betti`)

## Quick Start (Web & Backend)
```bash
cd arena
npm install
npm run build
npm test
npm start
```
Open `http://localhost:3080`.

## Firebase Deploy
```bash
npx firebase-tools login
npx firebase-tools deploy --only hosting,firestore:rules,storage
```
