# Pocket English Tutor — Mobile App Shell (`mobile/`, Week 4)

Offline-first **React Native (Expo + TypeScript + `expo-sqlite`)** mobile app shell for **Pocket English Tutor**, built for the **Weeks 4–5 App Shell & Database** milestone.

## What Works Today (Zero Network Required)

- **SQLite Database (`src/db/`):** Full schema & repository for `sessions`, `messages`, `mistakes`, `flashcards` (with **SM-2 spaced repetition**), and local-first `reports` ("Report wrong correction" with opt-in export).
- **Bundled Offline Content (`src/bundled/`, synced from repo root):**
  - **20 CEFR A1–C1 Roleplay Scenarios** (`scenarios/scenarios.json`)
  - **15 Bilingual Error Explanations** (`explanations/error_types.json` — English + draft Khmer)
  - **100 CEFR A1–C1 Core Words** (`content/cefr_wordlist.json`)
  - **15 Khmer-Tailored Grammar Cheat Sheets + Quick Quizzes** (`content/grammar_cheatsheets.json`)
- **Inference Adapter Boundary (`src/services/inferenceAdapter.ts`):** Clean `LocalInferenceEngine` interface, RAM pack recommender (`Lite` 4 GB vs. `Standard` 6+ GB), `AppState` background memory-release hook, and whitespace/punctuation correction guard (`src/utils/correctionGuard.ts`), ready for `llama.rn` integration in **Weeks 6–8**.

## Commands

```powershell
cd mobile
npm install
npm run typecheck
npm test
npm start
```
