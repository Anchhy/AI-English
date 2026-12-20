# Weeks 1–4 Completion Checklist — Pocket English Tutor

## 1. Completed Engineering & Content Deliverables (Weeks 1–4)

### Week 1 — Niche, Taxonomy, Prompts & Outreach
- [x] Git repo initialized on `main`, `.gitignore` configured, architecture docs preserved (`docs/architecture.md`).
- [x] Khmer learner niche locked (`docs/niche.md`, CEFR A1–C1, L1-transfer matrix, assumptions flagged *"to verify with real learners"*).
- [x] 15-category error taxonomy + draft Khmer explanations (`explanations/error_types.json`, `"review_status": "needs_native_review"`).
- [x] 20 CEFR A1–C1 roleplay scenarios (`scenarios/scenarios.json`).
- [x] Roleplay chat prompt (`prompts/chat.md`), conservative JSON correction prompt with 6 few-shots (`prompts/correction.md`), and `llama.cpp` GBNF grammar (`prompts/correction.gbnf`).
- [x] Pilot waitlist Google Form blueprint (`outreach/waitlist_form.md`) and recruiting copy (`outreach/recruiting_post.md`).

### Week 2 — Evaluation Set Expansion (510 Items) & Corpus Tooling
- [x] Expanded `eval/eval.jsonl` from 60 to **510 synthetic sentences** (`"source": "synthetic"`): **255 error sentences** (17 per category across all 15 error types) and **255 clean sentences** (51 per CEFR level A1–C1).
- [x] Built `eval/validate_eval.py` enforcing schema rules, duplicate checks, and zero few-shot prompt leakage.
- [x] Built `eval/import_corpora.py` + `eval/templates/khmer_learner_collection_template.csv` to merge local W&I+LOCNESS `.m2`, JFLEG, and consented real Khmer learner CSV files into gitignored `data/raw/eval_full_local.jsonl`.

### Week 3 — Candidate Model Audit, Live Benchmarking & Fine-Tune Plan
- [x] Audited licenses, commercial store compliance, GGUF `Q4_K_M` sizes, and Lite (4 GB) vs. Standard (6+ GB) RAM tiers for `Qwen3 1.7B`, `Llama 3.2 3B`, `Gemma 3 4B`, `Qwen3 4B`, and `Phi-4-mini` (`docs/model-candidates.md`).
- [x] Upgraded `benchmark/run_benchmark.py` with worker concurrency, latency measurement, and `"think": false` low-latency decoding parity.
- [x] Built `benchmark/compare_models.py` and `benchmark/run_all_candidates.ps1` to generate `docs/phase0-benchmark-report.md`.
- [x] Documented license-safe Unsloth QLoRA contingency recipe (`docs/qlora-finetune-plan.md`).

### Week 4 — Bundled Offline Content & React Native (Expo + SQLite) App Shell
- [x] Authored 100 bundled CEFR A1–C1 words (`content/cefr_wordlist.json`) and 15 Khmer-tailored grammar cheat sheets with interactive self-check quizzes (`content/grammar_cheatsheets.json`), all Khmer strings marked `"review_status": "needs_native_review"`.
- [x] Scaffolded `mobile/` (Expo SDK 52 + TypeScript + `expo-sqlite`) with:
  - 5-table offline SQLite database (`sessions`, `messages`, `mistakes`, `flashcards`, `reports`).
  - SuperMemo **SM-2** spaced-repetition scheduler (`mobile/src/utils/sm2.ts`).
  - Whitespace/punctuation correction post-filter (`mobile/src/utils/correctionGuard.ts`).
  - 5 working offline screens (`ScenariosScreen`, `RoleplaySessionScreen`, `WordListScreen`, `GrammarCheatSheetsScreen`, `ReviewAndTierScreen`).
  - `LocalInferenceEngine` adapter & RAM tier selector (`mobile/src/services/inferenceAdapter.ts`) ready for `llama.rn` in Weeks 6–8.
  - Automated unit test suite (`npm test`) and strict TypeScript check (`npm run typecheck`).

---

## 2. Manual & Field To-Dos Before Week 5–8 Native Inference Integration

- [ ] **Native Khmer Review:** Verify Khmer drafts across `explanations/error_types.json` (15 items), `content/grammar_cheatsheets.json` (15 items), and `content/cefr_wordlist.json` (100 items), then update `"review_status"` to `"approved"`.
- [ ] **Publish Waitlist Form & Translated Post:** Translate `outreach/recruiting_post.md` into natural Khmer, publish the Google Form, and recruit 15–20 pilot testers.
- [ ] **Collect 30–50 Real Khmer Learner Sentences:** Record consented anonymized learner utterances in `data/raw/khmer_learners.csv` using `eval/templates/khmer_learner_collection_template.csv`.
- [ ] **Download External Research Corpora Locally:** Place W&I+LOCNESS and JFLEG in `data/raw/` (gitignored) and run `python eval/import_corpora.py` to test candidate models on external + real Khmer learner errors.
- [ ] **Complete Remaining Large Model Benchmarks (if not yet pulled):** Run `powershell -ExecutionPolicy Bypass -File benchmark/run_all_candidates.ps1` on fast Wi-Fi to compare all 5 models (`qwen3:1.7b`, `llama3.2:3b`, `phi4-mini`, `gemma3:4b`, `qwen3:4b`) in `docs/phase0-benchmark-report.md`.
- [ ] **Week 5 Polish & Weeks 6–8 Next Milestone:** Polish mobile UI layout on a physical budget Android test phone (`npx expo start --android`), then add Expo Dev Client + resumable Wi-Fi GGUF downloader + `llama.rn` bindings in Weeks 6–8.
