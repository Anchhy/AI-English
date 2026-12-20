# Pocket English Tutor

**Pocket English Tutor** is an offline, on-device AI English tutor app built for **native Khmer (ភាសាខ្មែរ) speakers** (CEFR A1–C1) learning everyday, academic, and workplace English.

Everything runs locally on the learner's phone after a one-time model download—no user accounts, no cloud inference bills, and full privacy. Roleplay conversation and grammar correction run as **two separate LLM calls**:
1. **Chat call** (`llama.cpp`): stays in character at the learner's CEFR level without interrupting flow.
2. **Correction call** (`llama.cpp` + GBNF grammar): outputs strictly constrained JSON (`{original, corrected, error_type}`) mapped to a human-reviewed English + Khmer explanation table.

> **Current status:** Completed through **Week 4** (Phase 0 Validation + Phase 1 App Shell & SQLite Database).
> - **Weeks 1–3 (Phase 0):** Khmer learner niche, 15-category error taxonomy, 510-sentence synthetic benchmark + local corpus importers, 20 CEFR A1–C1 scenarios, Chat/Correction prompts + GBNF grammar, candidate model license/footprint audit, QLoRA contingency plan, and local Ollama benchmark & multi-model comparison suite.
> - **Week 4 (Phase 1 Text MVP Start):** Bundled 100-word CEFR A1–C1 vocabulary list, 15 Khmer-tailored grammar cheat sheets, and React Native (Expo + TypeScript + `expo-sqlite`) offline app shell with SM-2 flashcard scheduling and local wrong-correction reporting.

## Repository Layout

```text
.
├── docs/
│   ├── architecture.md                           # On-device tech stack, device tiers & SQLite schema
│   ├── niche.md                                  # Target Khmer learner profile, use cases & L1 error patterns
│   ├── model-candidates.md                       # Week 3 license, GGUF Q4_K_M size & RAM-tier audit
│   ├── phase0-benchmark-report.md                # Multi-model Ollama benchmark report & gate status
│   ├── qlora-finetune-plan.md                    # License-safe Unsloth QLoRA contingency plan
│   ├── week1-checklist.md                        # Week 1 checklist
│   ├── weeks1-4-checklist.md                     # Full Weeks 1–4 status & manual Week 5+ checklist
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
│   ├── correction.md                             # Strict JSON grammar-correction prompt (with 6 few-shots)
│   └── correction.gbnf                           # llama.cpp GBNF grammar constraining correction output
├── benchmark/
│   ├── README.md                                 # Local Ollama benchmarking instructions
│   ├── run_benchmark.py                          # Concurrent Ollama benchmark script (`think: false` parity)
│   ├── compare_models.py                         # Multi-model comparison & Markdown report generator
│   ├── run_all_candidates.ps1                    # Sequential pull + benchmark runner for all 5 candidates
│   └── results/                                  # Per-model JSON benchmark reports
├── mobile/                                       # Week 4 React Native (Expo + TypeScript + expo-sqlite) app
│   ├── App.tsx                                   # Offline bottom-tab shell + background memory hook
│   ├── src/db/                                   # SQLite DDL & repository (sessions, messages, mistakes, flashcards, reports)
│   ├── src/screens/                              # Roleplays, Session Chat, Word List, Grammar, SM-2 Review
│   ├── src/services/                             # Bundled content loader & Weeks 6–8 llama.rn adapter boundary
│   ├── src/utils/                                # SM-2 scheduler & whitespace/punctuation correction guard
│   └── tests/core.test.ts                        # Unit tests for SM-2, correction guard, DDL & bundled assets
└── outreach/
    ├── waitlist_form.md                          # Google Form questions for pilot tester waitlist
    └── recruiting_post.md                        # Pilot tester recruiting post (English + Khmer note)
```

## Quick Commands

```powershell
# 1. Validate the 510-item evaluation dataset
python eval/validate_eval.py

# 2. Run a benchmark (dry-run or live Ollama model) & generate comparison report
python benchmark/run_benchmark.py --dry-run
python benchmark/run_benchmark.py qwen3:1.7b --workers 2
python benchmark/compare_models.py --write-report

# 3. Verify & run the Week 4 React Native mobile app shell
cd mobile
npm install
npm run typecheck
npm test
npm start
```

## Data & Translation Policy

- **No invented "real learner" data:** All AI-authored test items carry `"source": "synthetic"`. External corpora and real learner samples carry explicit provenance and license metadata.
- **Human-reviewed Khmer text:** All Khmer explanations, grammar tips, and word glosses carry `"review_status": "needs_native_review"` until verified by a native Khmer reviewer.
