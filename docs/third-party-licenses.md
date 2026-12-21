# Third-Party Models, Libraries & Content Licenses (Week 23 Audit)

Verified prior to store packaging (`kh.pocketenglishtutor.app`). Include this notice inside the app's About / Credits screen and store compliance bundle.

## 1. On-Device AI Model Weights (Downloaded Over Wi-Fi)

| Artifact | Upstream Source | License | Commercial Redistribution Allowed | Required Attribution |
| --- | --- | --- | :---: | --- |
| `Qwen3-1.7B-Q4_K_M.gguf` | `Qwen/Qwen3-1.7B` (`unsloth/Qwen3-1.7B-GGUF`) | **Apache-2.0** | Yes | Retain Apache-2.0 License & Alibaba Cloud Qwen copyright notice |
| `Qwen3-4B-Q4_K_M.gguf` | `Qwen/Qwen3-4B-GGUF` | **Apache-2.0** | Yes | Retain Apache-2.0 License & Alibaba Cloud Qwen copyright notice |
| `ggml-base.en-q5_1.bin` | `openai/whisper` (`ggerganov/whisper.cpp`) | **MIT** | Yes | Retain OpenAI Whisper & Georgi Gerganov MIT copyright notices |
| `ggml-small.en-q5_1.bin` | `openai/whisper` (`ggerganov/whisper.cpp`) | **MIT** | Yes | Retain OpenAI Whisper & Georgi Gerganov MIT copyright notices |

## 2. Native Inference & Mobile Runtime Libraries

| Library | License | Notes |
| --- | --- | --- |
| `llama.cpp` & `llama.rn` | **MIT** | On-device GGUF inference & GBNF grammar decoding |
| `whisper.cpp` & `whisper.rn` | **MIT** | On-device offline English speech-to-text |
| `expo`, `expo-sqlite`, `expo-file-system`, `expo-av`, `expo-speech`, `expo-network`, `expo-device`, `expo-sharing`, `expo-notifications` | **MIT** | Expo SDK 52 native modules |
| `react`, `react-native` | **MIT** | Mobile UI runtime |

## 3. Bundled Pedagogical Content & Evaluation Data

- **Bundled App Assets (`scenarios/scenarios.json`, `explanations/error_types.json`, `content/cefr_wordlist.json`, `content/grammar_cheatsheets.json`):** Project-authored original material (`Copyright © 2026 Pocket English Tutor`). Ensure all Khmer strings carry `"review_status": "approved"` after native Khmer editor sign-off before public store launch.
- **Repository Evaluation Set (`eval/eval.jsonl`):** 510 project-authored synthetic test items (`CC0-1.0`).
- **Non-Commercial Research Corpora (`W&I+LOCNESS`, `JFLEG`):** Excluded from this repository (`data/raw/` gitignored) and **never** bundled in the mobile app or used to train commercial model weights.
