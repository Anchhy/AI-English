# Candidate On-Device Models: License, Footprint & Tier Audit (Weeks 2–3)

Before committing mobile engineering time to `llama.rn`, every candidate model for **Pocket English Tutor** is audited for:
1. **Commercial Redistribution & Store License Compliance**
2. **Quantized GGUF (`Q4_K_M`) Disk & Working RAM Footprint**
3. **Target Device Tier Fit** (`Lite ~4 GB RAM` vs. `Standard 6+ GB RAM`)
4. **Grammar Correction Benchmark Gate** (`>= 85%` catch rate, `<= 10%` false-positive rate, no error category `< 70%`)

---

## 1. Candidate Comparison Matrix

| Candidate Model | Params | Ollama Tag | GGUF `Q4_K_M` File Size | Est. Peak RAM (`ctx=2048`) | License | Commercial App Store Use | Target Device Tier |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **Qwen3 1.7B** | ~1.7B | `qwen3:1.7b` | **~1.28 GB** | ~1.8–2.1 GB | **Apache-2.0** | **Yes — Permissive** (retain copyright & NOTICE) | **Lite (4 GB RAM)** |
| **Llama 3.2 3B Instruct** | ~3.21B | `llama3.2:3b` | **~1.92–2.02 GB** | ~2.6–3.0 GB | **Llama 3.2 Community License** | **Yes, with terms** (<700M MAU, include `"Built with Llama"` attribution & license) | **Standard (6+ GB RAM)** *(borderline on 4 GB)* |
| **Gemma 3 4B IT** *(text GGUF)* | ~3.88B | `gemma3:4b` | **~2.32 GB** *(text-only GGUF; ~3.3 GB with mmproj)* | ~3.1–3.5 GB | **Gemma Terms of Use** | **Yes, with Prohibited Use Policy** (include Gemma notice & prohibited-use restrictions) | **Standard (6+ GB RAM)** |
| **Qwen3 4B** | ~4.0B | `qwen3:4b` | **~2.33–2.50 GB** | ~3.1–3.6 GB | **Apache-2.0** | **Yes — Permissive** (retain copyright & NOTICE) | **Standard (6+ GB RAM)** |
| **Phi-4-mini Instruct** | ~3.84B | `phi4-mini` | **~2.49 GB** | ~3.2–3.7 GB | **MIT License** | **Yes — Permissive** (retain MIT copyright notice) | **Standard (6+ GB RAM)** |

---

## 2. Critical Implementation Notes per Model Family

### Qwen3 (`1.7B` and `4B`) — Primary Lite & Standard Pairing
- **Disable Thinking Mode in Production & Benchmarking:** Qwen3 supports hybrid thinking (`<think>...</think>`). On mobile CPUs and in JSON-constrained correction calls, thinking mode adds 5–15x latency and wastes context budget. Always pass `"think": false` (Ollama API) or `/no_think` / chat-template `enable_thinking=False` (`llama.cpp` / `llama.rn`) alongside `prompts/correction.gbnf`.
- **Licensing Advantage:** **Apache-2.0** is the cleanest license in the group for CDN weight hosting, QLoRA fine-tuning, and Apple App Store / Google Play commercial distribution.

### Phi-4-mini (`3.84B`)
- **Licensing Advantage:** **MIT License**—equally permissive for commercial redistribution and QLoRA adapter merging.
- **Strong Instruction Following:** Performs well on structured JSON tasks, though its ~2.49 GB `Q4_K_M` footprint excludes 4 GB Lite-tier phones once Android OS + React Native + SQLite overhead (~1.8–2.2 GB) are accounted for.

### Llama 3.2 3B Instruct (`3.21B`)
- **Sweet-Spot Mid Size (~1.95 GB):** Slightly lighter than 4B models, useful on 6 GB mid-range phones when paired with Whisper Base + Piper TTS.
- **License Checklist Before Release:** Must display `"Built with Llama"` in the About/Model Credits screen, bundle the Llama 3.2 Community License text, and prefix any redistributed fine-tuned derivative model name with `"Llama-"`.

### Gemma 3 4B IT (`3.88B`)
- **Strip Multimodal Projector (`mmproj`) for Text/Voice Tutor:** Default `gemma3:4b` bundles vision weights (~3.3 GB in Ollama). When packaging GGUF weights for `llama.rn`, ship the **text-only `Q4_K_M` GGUF (~2.32 GB)** because Pocket English Tutor does not use image inputs.
- **License Checklist:** Must include Gemma Terms of Use notice and comply with Google's Gemma Prohibited Use Policy.

---

## 3. Recommended Two-Tier Packaging Strategy (Pending Benchmark Gate)

1. **Lite Pack (~4 GB RAM Android phones):**
   - **LLM:** `Qwen3-1.7B-Q4_K_M.gguf` (~1.28 GB)
   - **Voice (Phase 3):** Text-only default, or optional `ggml-base.en.bin` (~142 MB) + Piper ONNX voice (~60 MB) loaded sequentially (unloading LLM or swapping STT/TTS).
2. **Standard Pack (6 GB+ RAM phones):**
   - **LLM:** Winner of `Qwen3-4B-Q4_K_M.gguf` (~2.4 GB), `Phi-4-mini-instruct-Q4_K_M.gguf` (~2.49 GB), or `Llama-3.2-3B-Instruct-Q4_K_M.gguf` (~1.95 GB) on `benchmark/compare_models.py`.
   - **Voice (Phase 3):** `ggml-small.en.bin` (~466 MB) + Piper / Kokoro TTS.

> **Verification Reminder:** Re-verify exact upstream `LICENSE` files on each model's official Hugging Face repository immediately prior to Week 23 store submission.
