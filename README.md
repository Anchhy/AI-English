# Pocket English Tutor

**Pocket English Tutor** is an offline, on-device AI English tutor app built for **native Khmer (ភាសាខ្មែរ) speakers** (CEFR A1–C1) learning everyday, academic, and workplace English.

Everything runs locally on the learner's phone after a one-time model download—no user accounts, no cloud inference bills, and full privacy. Roleplay conversation and grammar correction run as **two separate LLM calls**:
1. **Chat call** (`llama.cpp`): stays in character at the learner's CEFR level without interrupting flow.
2. **Correction call** (`llama.cpp` + GBNF grammar): outputs strictly constrained JSON (`{original, corrected, error_type}`) mapped to a human-reviewed English + Khmer explanation table.

> **Current status:** Week 1 (Phase 0 — Validate). Locking the Khmer learner niche, error taxonomy, evaluation dataset foundation, roleplay scenarios, prompts/GBNF grammar, local Ollama benchmark harness, and pilot recruiting materials. No mobile app code yet.

## Repository Layout

```text
.
├── docs/
│   ├── architecture.md                           # On-device tech stack, device tiers & SQLite schema
│   ├── niche.md                                  # Target Khmer learner profile, use cases & L1 error patterns
│   ├── week1-checklist.md                        # Week 1 deliverables & manual action items
│   └── Pocket English Tutor 24-Week Solo Plan.pdf# Full 24-week roadmap
├── explanations/
│   └── error_types.json                          # Error taxonomy + English & draft Khmer explanations
├── eval/
│   ├── schema.md                                 # JSONL evaluation record specification
│   ├── SOURCES.md                                # Public learner corpora & licensing/download guide
│   └── eval.jsonl                                # Labeled evaluation sentences (starter synthetic set)
├── scenarios/
│   └── scenarios.json                            # 20 CEFR A1–C1 roleplay scenarios
├── prompts/
│   ├── chat.md                                   # Roleplay partner prompt template
│   ├── correction.md                             # Strict JSON grammar-correction prompt (with few-shots)
│   └── correction.gbnf                           # llama.cpp GBNF grammar constraining correction output
├── benchmark/
│   ├── README.md                                 # Local Ollama benchmarking instructions
│   ├── run_benchmark.py                          # Catch-rate & false-positive evaluation script
│   └── results/                                  # Per-model JSON benchmark reports (generated)
└── outreach/
    ├── waitlist_form.md                          # Google Form questions for pilot tester waitlist
    └── recruiting_post.md                        # Pilot tester recruiting post (English + Khmer note)
```

## Documentation

- **Architecture & Stack:** [`docs/architecture.md`](docs/architecture.md)
- **24-Week Roadmap:** [`docs/Pocket English Tutor 24-Week Solo Plan.pdf`](docs/Pocket%20English%20Tutor%2024-Week%20Solo%20Plan.pdf)
- **Benchmarking Guide:** [`benchmark/README.md`](benchmark/README.md)

## Data & Translation Policy

- **No invented "real learner" data:** All AI-authored test items carry `"source": "synthetic"`. External corpora and real learner samples carry explicit provenance and license metadata.
- **Human-reviewed Khmer explanations:** All Khmer explanations in `explanations/error_types.json` are marked `"review_status": "needs_native_review"` until verified by a native Khmer reviewer.
