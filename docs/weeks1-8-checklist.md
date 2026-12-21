# Weeks 1–8 Completion Checklist — Pocket English Tutor

## 1. Completed Milestones (Weeks 1–8)

### Phase 0: Validate (Weeks 1–3)
- [x] **Week 1 — Niche, Taxonomy, Scenarios, Prompts & Outreach:** Locked native Khmer (`km`) niche (`docs/niche.md`), 15 error types with draft Khmer explanations (`explanations/error_types.json`), 20 CEFR A1–C1 scenarios (`scenarios/scenarios.json`), Chat + Correction prompts + GBNF grammar (`prompts/`), and waitlist/recruiting materials (`outreach/`).
- [x] **Week 2 — 510-Item Eval Set & Corpus Importers:** Expanded `eval/eval.jsonl` to **510 synthetic items** (255 error = 17 × 15 categories; 255 clean = 51 × 5 CEFR levels), validated via `eval/validate_eval.py`, plus local W&I+LOCNESS / JFLEG / Khmer CSV importer (`eval/import_corpora.py`).
- [x] **Week 3 — Model License Audit, Live Benchmark & Fine-Tune Plan:** Audited `Qwen3 1.7B/4B`, `Llama 3.2 3B`, `Phi-4-mini`, and `Gemma 3 4B` (`docs/model-candidates.md`), ran 510-item live Ollama benchmark + false-positive prompt v0.2 tightening (`docs/phase0-benchmark-report.md`), and documented license-safe QLoRA contingency (`docs/qlora-finetune-plan.md`).

### Phase 1: Text MVP — App Shell, Database, Downloader & On-Device Inference (Weeks 4–8)
- [x] **Weeks 4–5 — App Shell, SQLite v2 & Bundled Content (`content/`, `mobile/`):**
  - Bundled 100 CEFR A1–C1 words (`content/cefr_wordlist.json`), 15 Khmer-tailored grammar cheat sheets with Quick Check quizzes (`content/grammar_cheatsheets.json`), 20 roleplay scenarios (with **Core 12 MVP** vs. **All 20** toggle), and synced prompts + GBNF grammar (`mobile/scripts/sync-bundled-content.mjs`).
  - Versioned SQLite v2 schema (`sessions`, `messages`, `mistakes`, `flashcards`, `reports`, `model_downloads`, `app_settings`) with safe `PRAGMA user_version` migration (`mobile/src/db/`).
  - Sliding-window context builder (`level + scenario + last 8 SQLite messages`, `mobile/src/services/contextBuilder.ts`), session history & 1-tap session resumption, and SuperMemo SM-2 spaced repetition (`mobile/src/utils/sm2.ts`).
- [x] **Week 6 — Device RAM Detection & Verified GGUF Pack Manifest:**
  - Hardware RAM detection via `expo-device` (`< 5.5 GiB` → `Lite` pack; `>= 5.5 GiB` → `Standard` pack) in `mobile/src/services/deviceTier.ts` & `mobile/src/utils/deviceAndNetworkPolicy.ts`.
  - Verified Apache-2.0 Hugging Face GGUF manifest (`mobile/src/config/modelManifest.ts`) with exact byte sizes and cryptographic SHA-256 hashes for `Qwen3-1.7B-Q4_K_M.gguf` (`1,107,409,472` B) and `Qwen3-4B-Q4_K_M.gguf` (`2,497,280,256` B), plus a 7.5 KB immutable self-test probe.
- [x] **Week 7 — Resumable Wi-Fi-Only Downloader & Streaming SHA-256 Verifier:**
  - Wi-Fi-only download guard (`expo-network`) with automatic mid-download pause if Wi-Fi drops, free-disk headroom check (+256 MB safety buffer), and SQLite-persisted `DownloadResumable` state (`mobile/src/services/modelDownloader.ts`).
  - Pure-TypeScript incremental FIPS 180-4 SHA-256 hasher (`mobile/src/utils/sha256.ts`) streaming 3 MB slices (<4 MB peak JS RAM so 4 GB phones never OOM) and deleting/quarantining corrupt files.
- [x] **Week 8 — `llama.rn` Native Integration, GBNF Grammar & Models Manager Screen:**
  - Unified inference engine (`mobile/src/services/inferenceAdapter.ts`) integrating `llama.rn` (`initLlama`, token-streamed roleplay completion, `correction.gbnf`-constrained JSON correction, `AsyncMutex` call serialization, `AppState` background `context.release()`, and latency/tok/s telemetry).
  - Safe native TurboModule check so Play Store **Expo Go** runs without crashing and supports an optional LAN Ollama Dev Bridge.
  - Dedicated **Models** tab (`mobile/src/screens/ModelsScreen.tsx`) and 10 automated unit tests (`mobile/tests/core.test.ts` + `mobile/tests/weeks5to8.test.ts`).

---

## 2. Next Roadmap Milestones (Weeks 9–11 & Manual Tasks)

### Upcoming Phase 1 Completion (Weeks 9–11)
- [ ] **Week 9 — Background Correction Polish:** Decouple UI state further so the learner can start typing their next turn immediately while the queued background `correction.gbnf` check finishes and attaches per-message inline correction badges in chat history.
- [ ] **Week 10 — SM-2 Flashcard Notifications & Study Stats:** Local daily review reminders, mastery progress bars, and deck filtering (`Grammar Mistakes` vs. `CEFR Vocabulary`).
- [ ] **Week 11 — Safety, Opt-In Report Sharing & Real-Device Stress Test:** Native OS Share-sheet export for opt-in wrong-correction reports, 30-turn memory/thermal test on a physical 4 GB Android phone (`npm run download-llama-binaries && npx expo run:android`).

### Manual / Field Tasks Still Needed
- [ ] **Native Khmer Review:** Verify Khmer drafts in `explanations/error_types.json`, `content/grammar_cheatsheets.json`, and `content/cefr_wordlist.json`, then flip `"review_status"` to `"approved"`.
- [ ] **Pilot Recruiting & Real Khmer Sentences:** Publish the translated recruiting post + Google Form (`outreach/`) and collect 30–50 consented real Khmer learner sentences.
- [ ] **Benchmark 1.7B–4B Candidates on Fast Wi-Fi:** Run `powershell -ExecutionPolicy Bypass -File benchmark/run_all_candidates.ps1` to compare `qwen3:1.7b`, `llama3.2:3b`, `phi4-mini`, `gemma3:4b`, and `qwen3:4b` in `docs/phase0-benchmark-report.md`.
