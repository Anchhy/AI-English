# Pocket English Tutor (v1.0.0 — Full 24-Week Roadmap Complete)

**Pocket English Tutor** is an offline, on-device AI English tutor app built for **native Khmer (ភាសាខ្មែរ) speakers** (CEFR A1–C1) learning everyday, academic, and workplace English.

Everything runs locally on the learner's phone after a one-time Wi-Fi model download—no user accounts, no cloud inference bills, and 100% on-device privacy.

## Architecture Summary

1. **Split Chat + Grammar-Constrained Correction (`llama.rn` / `llama.cpp`):**
   - **Roleplay Chat Call:** Streams 1–3 CEFR-matched in-character sentences using the last 8 SQLite turns without interrupting conversation flow.
   - **Background Correction Call:** Runs asynchronously in the background with `prompts/correction.gbnf` to produce strictly valid `{"original", "corrected", "error_type"}` JSON mapped to human-reviewed English + Khmer explanations (`explanations/error_types.json`), suppressing whitespace/punctuation-only edits.
2. **Offline Voice Mode (`whisper.rn` + `expo-av` + `expo-speech`):**
   - **Editable Whisper Transcripts:** Offline `ggml-base.en` / `ggml-small.en` transcription always routes through an editable confirmation bar so speech-recognition slips are never counted as grammar mistakes.
   - **Multi-Speed & Tap-a-Word TTS:** `1.0×` normal playback, `0.75×` slow playback, and **tap-any-word pronunciation replay** (`0.8×`) on every assistant turn.
   - **Two-Strategy Memory Manager:** Switchable `sequential_unload_all` (safe on 4 GB Lite phones) vs. `resident_llm_swap_audio` (fast `<= 3.5s` turns on 6+ GB Standard phones) with automatic RAM release when backgrounded.

## Completed Roadmap Phases (Weeks 1–24)

- **Phase 0 — Validate (Weeks 1–3):** Khmer niche (`docs/niche.md`), 15 error categories (`explanations/error_types.json`), 510-item synthetic benchmark + W&I+LOCNESS/JFLEG/Khmer importers (`eval/`), 20 scenarios (`scenarios/scenarios.json`), Chat/Correction prompts + GBNF (`prompts/`), model license audit (`docs/model-candidates.md`), and Ollama benchmark suite (`benchmark/`).
- **Phase 1 — Text MVP (Weeks 4–11):** Expo SDK 52 + TypeScript + SQLite v3 app (`mobile/`), 100 bundled CEFR words & 15 Khmer grammar cheat sheets (`content/`), Wi-Fi-only resumable downloader, 3 MB chunked non-OOM SHA-256 verifier, `llama.rn` GBNF engine, non-blocking background correction badges, SM-2 spaced repetition + daily offline reminders, and opt-in Share Sheet wrong-correction exports.
- **Phase 2 — Pilot & QLoRA Pipeline (Weeks 12–14):** 7-day pilot scenario tracker, opt-in feedback analyzer (`pilot/analyze_pilot_reports.py`), and license-safe, leak-checked Unsloth 4-bit QLoRA trainer + GGUF exporter (`finetune/`).
- **Phase 3 — Voice Mode (Weeks 15–20):** Verified Whisper Base/Small GGML manifest, editable voice transcript bar, `1.0×`/`0.75×` + tap-a-word offline TTS, and two-strategy memory & latency profiler.
- **Phase 4 — Polish & Store Release (Weeks 21–24):** Weekly summary (streaks + Top 3 recurring errors), upfront-download-size onboarding modal, ethical Free Core 12 / Pro All 20 paywall, privacy policy (`docs/privacy-policy.md`), third-party license audit (`docs/third-party-licenses.md`), store listing & OTA model manifest (`store/`), Android 15+ 16 KB page-alignment plugin (`mobile/plugins/withAndroid16KbAlignment.js`), and 3-tier QA gate (`docs/week24-release-qa.md`).

## Repository Layout

```text
.
├── docs/                                # Architecture, niche, benchmark report, privacy, licenses & Week 24 QA
├── explanations/error_types.json        # 15 error categories + English & draft Khmer explanations
├── content/                             # 100 bundled CEFR words + 15 Khmer grammar cheat sheets
├── scenarios/scenarios.json             # 20 CEFR A1–C1 roleplay scenarios
├── prompts/                             # chat.md, correction.md (v0.2), correction.gbnf
├── eval/                                # 510-item eval.jsonl, validator & corpus importers
├── benchmark/                           # Concurrent Ollama benchmark & multi-model comparison scripts
├── pilot/analyze_pilot_reports.py       # Phase 2 opt-in pilot feedback triage tool
├── finetune/                            # Week 14 license-safe dataset builder & Unsloth QLoRA GGUF trainer
├── store/                               # Play Store listing copy & remote OTA model-update-manifest.json
├── outreach/                            # Google Form waitlist blueprint & recruiting post
└── mobile/                              # React Native (Expo SDK 52 + SQLite v3 + llama.rn + whisper.rn)
```

## Verification & Run Commands

```powershell
# 1. Validate eval set, Phase 2 pilot/QLoRA self-tests & dry-run benchmark
python eval/validate_eval.py
python pilot/analyze_pilot_reports.py --self-test
python finetune/prepare_dataset.py --self-test
python finetune/train_qlora_unsloth.py --dry-run
python benchmark/run_benchmark.py --dry-run

# 2. Run all 14 mobile unit tests, strict TypeScript check & Expo dev server
cd mobile
npm test
npm run typecheck
npx expo start

# 3. Native Android build (C++ llama.rn + whisper.rn + 16 KB page alignment)
cd mobile
npm run download-llama-binaries
npx expo run:android
```

## Data & Translation Policy

- **No invented "real learner" data:** All AI-authored test items carry `"source": "synthetic"`.
- **Human-reviewed Khmer text:** All Khmer strings carry `"review_status": "needs_native_review"` until approved by a native Khmer reviewer prior to store submission.
