# Week 1 Checklist — Pocket English Tutor (Phase 0: Validate)

## 1. Completed in Week 1 Repo Setup

- [x] **Step 0 — Repository & Folder Layout**
  - Initialized Git repo on `main` connected to `https://github.com/Anchhy/AI-English.git`.
  - Added `.gitignore` excluding model weights (`models/*.gguf`, `*.bin`), secrets (`.env`), Python caches (`__pycache__`), OS metadata (`.DS_Store`), and raw datasets (`data/raw/`).
  - Preserved architecture specification in `docs/architecture.md` and roadmap PDF in `docs/Pocket English Tutor 24-Week Solo Plan.pdf`, and wrote a concise root `README.md`.
- [x] **Step 1 — Niche Definition (`docs/niche.md`)**
  - Locked target audience: **native Khmer (ភាសាខ្មែរ) speakers**, CEFR A1–C1 (core sweet spot A2–B1).
  - Documented top 5 use cases, Khmer L1-transfer error patterns, and open assumptions marked *"to verify with real learners"*.
- [x] **Step 2 — Error Taxonomy & Explanation Table (`explanations/error_types.json`)**
  - Defined 15 error categories (`missing_article`, `wrong_article`, `verb_tense`, `subject_verb_agreement`, `preposition`, `word_order`, `plural_noun`, `missing_verb_be`, `missing_auxiliary`, `modal_verb`, `pronoun_form`, `word_choice`, `spelling`, `capitalization_punctuation`, `other`).
  - Included one-line English explanations, bad/good examples, and draft Khmer explanations tagged `"review_status": "needs_native_review"`.
- [x] **Step 3 — Evaluation Foundation (`eval/`)**
  - Defined JSONL record specification in `eval/schema.md`.
  - Documented public learner corpora (**BEA-2019 / W&I+LOCNESS**, **JFLEG**, and **Tatoeba**), license boundaries, download commands, and Phase 0 dataset targets in `eval/SOURCES.md`.
  - Created starter `eval/eval.jsonl` with **60 synthetic sentences** (`"source": "synthetic"`): 30 error sentences (2 across each of the 15 error types) and 30 correct sentences across A1–C1.
- [x] **Step 4 — Roleplay Scenarios (`scenarios/scenarios.json`)**
  - Authored 20 roleplay scenarios across A1–C1 (4 per CEFR level), each with `id`, `title`, `level`, `learner_goal`, `ai_role`, `opening_line`, 5 `key_phrases`, and `system_prompt`.
- [x] **Step 5 — Prompts & Grammar Constraint (`prompts/`)**
  - Wrote CEFR-adapted roleplay partner prompt (`prompts/chat.md`) that never interrupts for grammar.
  - Wrote conservative JSON-only correction prompt (`prompts/correction.md`) with 6 few-shot examples (including 2 correct sentences left unchanged).
  - Wrote `llama.cpp` GBNF grammar (`prompts/correction.gbnf`) constraining output shape and `error_type` enum.
- [x] **Step 6 — Local Ollama Benchmark Harness (`benchmark/`)**
  - Built `benchmark/run_benchmark.py` (with whitespace/punctuation-only diff filtering, per-error-type catch rates, false-positive scoring, and Phase 0 exit gate check) and verified `--dry-run`.
  - Documented usage and candidate model commands in `benchmark/README.md`.
- [x] **Step 7 — Pilot Waitlist & Recruiting (`outreach/`)**
  - Drafted Google Form questions in `outreach/waitlist_form.md` and tester outreach copy in `outreach/recruiting_post.md`.

---

## 2. Manual To-Do List (Must Be Done by Hand — Rest of Week 1 & Week 2)

### A. Native Khmer Review & Translation
- [ ] **Review `explanations/error_types.json`:** Review (or ask a strong bilingual Khmer teacher/editor to check) all 15 `explanation_km_draft` strings for naturalness and clarity. Remove `[DRAFT]` and update `"review_status"` from `"needs_native_review"` to `"approved"` once verified.
- [ ] **Translate `outreach/recruiting_post.md` into Khmer:** Write a warm, natural Khmer version (do not post raw machine translation) and add bilingual Khmer helper labels to your Google Form.

### B. Waitlist Launch & Real Khmer Learner Sentences
- [ ] **Create the Google Form:** Copy the 10 questions from `outreach/waitlist_form.md` into Google Forms and paste the live form link into your translated recruiting post.
- [ ] **Post to learner communities:** Share in Cambodian university student groups, English clubs, and language-center channels to recruit **15–20 pilot testers** (and verify actual phone RAM distribution + top use cases marked *"to verify with real learners"* in `docs/niche.md`).
- [ ] **Collect 30–50 real Khmer learner sentences:** Ask consenting sign-ups (Question 10 on the form) to write 3–5 short English sentences, anonymize all PII, label `corrected` and `error_types`, and record `"source": "khmer_learner_optin"` with written consent.

### C. Expand Evaluation Set to Phase 0 Target (~500–550 Sentences)
- [ ] **Download BEA-2019 (W&I+LOCNESS) and JFLEG into `data/raw/`:** Follow `eval/SOURCES.md` (accept W&I+LOCNESS research terms; `git clone` JFLEG into `data/raw/jfleg/`). **Keep raw files local (`data/raw/` is gitignored) to respect non-commercial / no-redistribution licenses.**
- [ ] **Assemble full local evaluation set:** Combine public corpus samples + 30–50 real Khmer learner sentences to reach **~250 error sentences** and **250–300 correct sentences** across A1–C1.

### D. Pull Candidate Mobile Models & Run Ollama Benchmarks
- [ ] **Pull 1.7B–4B candidate models in Ollama:** *(Ollama `v0.35.1` is already installed on this PC; only coder models are pulled so far.)*
  ```powershell
  ollama pull qwen3:1.7b
  ollama pull qwen3:4b
  ollama pull llama3.2:3b
  ollama pull phi4-mini
  ollama pull gemma3:4b
  ```
- [ ] **Verify commercial model licenses & Q4_K_M GGUF sizes:** Check each candidate model's current license and quantized RAM/disk footprint for Lite (4 GB RAM) vs. Standard (6+ GB RAM) Android tiers.
- [ ] **Run `benchmark/run_benchmark.py`:** Benchmark each candidate model first on the 60-sentence synthetic starter set, then on the full 500+ sentence eval set, checking against the **Phase 0 Exit Gate** (`>= 85%` catch rate, `<= 10%` false-positive rate, no error type `< 70%`).
