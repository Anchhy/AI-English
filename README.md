# Pocket English Tutor

**Pocket English Tutor** is an offline, on-device AI English tutor app built for **native Khmer (ភាសាខ្មែរ) speakers** (CEFR A1–C1) learning everyday, academic, and workplace English.

Everything runs locally on the learner's phone after a one-time model download—no user accounts, no cloud inference bills, and full privacy. Roleplay conversation and grammar correction run as **two separate LLM calls**:
1. **Chat call** (`llama.cpp` / `llama.rn`): streams short, CEFR-matched in-character replies without interrupting flow.
2. **Correction call** (`llama.cpp` / `llama.rn` + GBNF grammar): outputs strictly constrained JSON (`{original, corrected, error_type}`) mapped to a human-reviewed English + Khmer explanation table.

> **Current status:** Completed through **Week 8** (Phase 0 Validation + Phase 1 App Shell, SQLite v2, Resumable Wi-Fi Downloader, Chunked SHA-256 Verifier & `llama.rn` On-Device Inference).
> - **Weeks 1–3 (Phase 0):** Khmer learner niche, 15-category error taxonomy, 510-sentence synthetic benchmark + local corpus importers, 20 CEFR A1–C1 scenarios, Chat/Correction prompts + GBNF grammar, candidate model license/footprint audit, QLoRA contingency plan, and local Ollama benchmark & comparison suite.
> - **Weeks 4–5 (App Shell & SQLite v2):** Bundled 100-word CEFR A1–C1 dictionary, 15 Khmer-tailored grammar cheat sheets with quizzes, Core 12 MVP vs. All 20 scenario browser, session history & resumption, sliding-window SQLite context builder (last 8 messages), and SM-2 flashcard scheduling.
> - **Weeks 6–8 (Downloader & `llama.rn` Inference):** Physical RAM detection (`Lite` ~4 GB vs. `Standard` 6+ GB), verified Hugging Face GGUF manifest with real SHA-256 digests, Wi-Fi-only resumable downloader with SQLite pause state, non-OOM 3 MB chunked SHA-256 checksum verifier, and native `llama.rn` GBNF-constrained inference + Models management screen.

## Repository Layout

```text
.
├── docs/
│   ├── architecture.md                           # On-device tech stack, device tiers & SQLite schema
│   ├── niche.md                                  # Target Khmer learner profile, use cases & L1 error patterns
│   ├── model-candidates.md                       # License, GGUF Q4_K_M size & RAM-tier audit
│   ├── phase0-benchmark-report.md                # Multi-model Ollama benchmark report & prompt v0.2 notes
│   ├── qlora-finetune-plan.md                    # License-safe Unsloth QLoRA contingency plan
│   ├── week1-checklist.md                        # Week 1 checklist
│   ├── weeks1-4-checklist.md                     # Weeks 1–4 checklist
│   ├── weeks1-8-checklist.md                     # Full Weeks 1–8 status & Weeks 9–11 roadmap
│   └── Pocket English Tutor 24-Week Solo Plan.pdf# Full 24-week roadmap
├── explanations/
│   └── error_types.json                          # 15 error categories + English & draft Khmer explanations
├── content/
│   ├── cefr_wordlist.json                        # 100 bundled offline CEFR A1–C1 words + Khmer drafts
│   └── grammar_cheatsheets.json                  # 15 bundled Khmer-tailored grammar guides + quick quizzes
├── eval/
│   ├── schema.md                                 # JSONL evaluation record specification
│   ├── SOURCES.md                                # Public learner corpora & licensing/download guide
│   ├── eval.jsonl                                # 510 synthetic evaluation sentences (255 error + 255 clean)
│   ├── validate_eval.py                          # Schema, duplicate & prompt-leakage validator
│   ├── import_corpora.py                         # Local W&I+LOCNESS (.m2), JFLEG & Khmer CSV merger
│   └── templates/khmer_learner_collection_template.csv
├── scenarios/
│   └── scenarios.json                            # 20 CEFR A1–C1 roleplay scenarios
├── prompts/
│   ├── chat.md                                   # Roleplay partner prompt template
│   ├── correction.md                             # Strict JSON grammar-correction prompt (v0.2)
│   └── correction.gbnf                           # llama.cpp GBNF grammar constraining correction output
├── benchmark/
│   ├── README.md                                 # Local Ollama benchmarking instructions
│   ├── run_benchmark.py                          # Concurrent Ollama benchmark script (`think: false` parity)
│   ├── compare_models.py                         # Multi-model comparison & Markdown report generator
│   ├── run_all_candidates.ps1                    # Sequential pull + benchmark runner for all 5 candidates
│   └── results/                                  # Per-model JSON benchmark reports
├── mobile/                                       # React Native (Expo SDK 52 + TypeScript + expo-sqlite + llama.rn)
│   ├── App.tsx                                   # 5-tab offline shell + auto-restore + background RAM release
│   ├── src/config/modelManifest.ts               # Verified Lite/Standard GGUF URLs, byte sizes & SHA-256 digests
│   ├── src/db/                                   # SQLite v2 DDL, migrations & repository
│   ├── src/screens/                              # Roleplays, Session Chat, Words, Grammar, Review, Models
│   ├── src/services/                             # Context builder, RAM tier detector, Wi-Fi downloader, llama.rn engine
│   ├── src/utils/                                # SM-2, correction guard, incremental SHA-256, AsyncMutex
│   └── tests/                                    # 10 unit tests covering Weeks 4–8 core logic
└── outreach/
    ├── waitlist_form.md                          # Google Form questions for pilot tester waitlist
    └── recruiting_post.md                        # Pilot tester recruiting post (English + Khmer note)
```

## Quick Commands

```powershell
# 1. Validate the 510-item evaluation dataset & run dry-run benchmark
python eval/validate_eval.py
python benchmark/run_benchmark.py --dry-run

# 2. Verify & run the Mobile App (unit tests + strict TypeScript + Expo dev server)
cd mobile
npm test
npm run typecheck
npx expo start

# 3. Build native Android Dev Client with C++ llama.rn on-device inference
cd mobile
npm run download-llama-binaries
npx expo run:android
```

## Data & Translation Policy

- **No invented "real learner" data:** All AI-authored test items carry `"source": "synthetic"`. External corpora and real learner samples carry explicit provenance and license metadata.
- **Human-reviewed Khmer text:** All Khmer explanations, grammar tips, and word glosses carry `"review_status": "needs_native_review"` until verified by a native Khmer reviewer.
