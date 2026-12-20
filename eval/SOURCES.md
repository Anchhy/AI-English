# Evaluation Data Sources & Expansion Guide

## 1. Current Dataset Status vs. Phase 0 Target

- **Repository Benchmark Set (`eval/eval.jsonl` — Week 2 Complete):** **510 synthetic sentences** (`"source": "synthetic"`, `"license": "CC0-1.0"`) — **255 error sentences** (17 per error type across all 15 categories in `explanations/error_types.json`) and **255 correct sentences** across CEFR A1–C1 (`A1: 101`, `A2: 104`, `B1: 118`, `B2: 103`, `C1: 84`). Validated via `python eval/validate_eval.py`.
- **Local Corpus & Real-Learner Merger (`eval/import_corpora.py`):** Merges `eval/eval.jsonl` with locally downloaded **W&I+LOCNESS `.m2`**, **JFLEG**, and consented **real Khmer learner CSV** records (`eval/templates/khmer_learner_collection_template.csv`) into `data/raw/eval_full_local.jsonl`.
- **Final Phase 0 Target (Weeks 1–2 Exit Gate):**
  - **~250 error sentences** labeled across our error taxonomy (covering A1–C1).
  - **250–300 correct sentences** (to rigorously test false-positive / over-correction rates).
  - **Including 30–50 sentences written by real native Khmer learners** collected with explicit consent (since public corpora under-represent Khmer L1 transfer errors such as missing copula `be`, uninflected verbs, and Khmer lexical calques).
- **Phase 0 Exit Gate Metrics:** Overall catch rate **>= 85%**, false-positive rate **<= 10%**, and **no individual error type below 70%**.

> **Important Repository Policy:** Do **not** commit external corpus sentences into this Git repository unless their license explicitly allows public redistribution. Store downloaded archives under `data/raw/` (which is excluded via `.gitignore`).

---

## 2. Public Learner-Error Corpora to Download

### A. BEA-2019 Shared Task: W&I+LOCNESS (Write & Improve + LOCNESS)
- **What it is:** Cambridge English *Write & Improve* learner essays paired with native/advanced *LOCNESS* texts, annotated with ERRANT error tags and CEFR proficiency levels (A, B, C, and native).
- **Official Links:**
  - Shared Task Overview & Downloads: https://www.cl.cam.ac.uk/research/nl/bea2019st/
  - Paper (Bryant et al., 2019): https://aclanthology.org/W19-4406/
- **License & Terms:**
  - Distributed by Cambridge Assessment / University of Cambridge for **non-commercial research and educational benchmarking** under the W&I+LOCNESS data usage agreement on the BEA-2019 page.
  - **Do NOT commit W&I+LOCNESS sentences to this public GitHub repo** and **do NOT use them to train a commercial fine-tuned model** without separate written permission. Keep locally in `data/raw/wi_locness/` for local evaluation only.
- **Download Instructions:**
  1. Visit https://www.cl.cam.ac.uk/research/nl/bea2019st/#data and read/accept the W&I+LOCNESS terms.
  2. Download `wi+locness_v2.1.bea19.tar.gz` into `data/raw/wi_locness/`.
  3. Extract the `.m2` files (`A.dev.gold.bea19.m2`, `B.dev.gold.bea19.m2`, `C.dev.gold.bea19.m2`, `N.dev.gold.bea19.m2`).
  4. Map ERRANT tags (e.g., `R:VERB:TENSE` -> `verb_tense`, `M:DET` -> `missing_article`, `R:PREP` -> `preposition`) into local JSONL files under `data/raw/` when building your local extended benchmark.

### B. JFLEG (JHU FLuency-Extended GUG Corpus)
- **What it is:** 1,501 English learner sentences (dev + test) sampled from GUG/TOEFL learners with 4 human fluency-and-grammar reference corrections per sentence.
- **Official Links:**
  - GitHub Repository: https://github.com/keisks/jfleg
  - Hugging Face Dataset: https://huggingface.co/datasets/jhu-clsp/jfleg
  - Paper (Napoles et al., 2017): https://aclanthology.org/E17-2037/
- **License & Terms:**
  - Released under **CC BY-NC-SA 4.0** (Creative Commons Attribution-NonCommercial-ShareAlike 4.0 — verify exact LICENSE file in the `keisks/jfleg` repository before redistribution or commercial model training).
  - Safe for local research benchmarking (`data/raw/jfleg/`), **not for commercial fine-tuning** due to the NonCommercial (`NC`) clause. Because this repo may back a commercial mobile app later, keep JFLEG files in `data/raw/jfleg/` rather than committing them to `eval/eval.jsonl`.
- **Download Instructions:**
  ```powershell
  New-Item -ItemType Directory -Force -Path data/raw/jfleg | Out-Null
  git clone https://github.com/keisks/jfleg.git data/raw/jfleg
  ```
  Inspect `data/raw/jfleg/dev/dev.src` + `dev.ref0..3` and `data/raw/jfleg/test/test.src` + `test.ref0..3`.

### C. Supplementary Permissive Source for Clean Correct Sentences: Tatoeba
- **What it is:** Community-curated everyday conversational sentences across levels.
- **Official Link:** https://tatoeba.org/en/downloads
- **License & Terms:** **CC BY 2.0 FR** (some individual public-domain/CC0 contributions). Requires attribution if redistributed; verify license per export if bundling.

---

## 3. Collecting 30–50 Real Khmer Learner Sentences (Week 1–2 Manual Task)

1. Collect short written sample responses (3–5 sentences per volunteer across everyday/workplace prompts) from consenting Cambodian learners via your pilot waitlist or university/language-center study groups.
2. Obtain explicit opt-in consent allowing anonymized sentences to be stored in the evaluation set.
3. Strip all PII (names, phone numbers, company names, student IDs).
4. Have a proficient bilingual reviewer or native English editor annotate `corrected`, `error_types`, and `level`, recording `"source": "khmer_learner_optin"` and `"license": "Learner Written Consent (anonymized)"`.
