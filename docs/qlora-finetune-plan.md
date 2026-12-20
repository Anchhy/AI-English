# QLoRA Fine-Tune Contingency Plan (Weeks 3 & 14)

Per the 24-Week Solo Plan, **Pocket English Tutor** ships base quantized GGUF models if they pass the **Phase 0 Exit Gate** (`>= 85%` catch rate, `<= 10%` false-positive rate, and all 15 error categories `>= 70%`). We trigger QLoRA fine-tuning **only** if prompt iteration fails to clear the gate on the benchmark or during the Week 12–14 Khmer learner pilot.

---

## 1. Strict Commercial Data-Licensing Guardrails

- **NEVER train commercial weights on non-commercial academic corpora** (`W&I+LOCNESS` and `JFLEG` carry non-commercial restrictions and remain strictly in `data/raw/` for offline evaluation only).
- **Allowed Training Sources (~1,000–1,500 curated single-sentence pairs):**
  1. Permissively licensed open datasets (`CC0`, `CC-BY`, `MIT`, `Apache-2.0`, such as Tatoeba clean sentences + project-authored synthetic error pairs).
  2. Anonymized real Khmer learner mistakes collected during the pilot **only from testers who explicitly granted commercial training consent**, audited for zero PII.
- **Zero Eval Leakage:** Compute normalized string hashes against `eval/eval.jsonl` and `data/raw/eval_full_local.jsonl` and purge any overlapping sentence before training.

---

## 2. Target Base Models & Unsloth QLoRA Recipe

- **Lite Tier Base:** `Qwen/Qwen3-1.7B` (Apache-2.0)
- **Standard Tier Base:** `Qwen/Qwen3-4B` (Apache-2.0) or `microsoft/Phi-4-mini-instruct` (MIT)

### Hyperparameters (Unsloth Single-GPU — fits 6 GB RTX 4050 Laptop GPU)

| Parameter | Value | Rationale |
| --- | --- | --- |
| `max_seq_length` | `512` | Input is one sentence + compact JSON instruction |
| `load_in_4bit` | `True` | Fits 1.7B/4B comfortably inside 6 GB VRAM |
| `lora_r` / `lora_alpha` | `16` / `32` | Sufficient capacity for narrow JSON correction task without overfitting |
| `target_modules` | `q_proj, k_proj, v_proj, o_proj, gate_proj, up_proj, down_proj` | Standard full linear adapter coverage |
| `Clean : Error ratio` | `45% clean / 55% error` | Prevents over-correction / false-positive drift on grammatical sentences |
| `learning_rate` | `2e-4` (cosine, `warmup_ratio=0.05`) | Stable 2–3 epoch convergence on ~1,200 examples |
| `loss_masking` | Assistant JSON response tokens only | Concentrates gradient on `{"original", "corrected", "error_type"}` |

---

## 3. Export, Quantization & Re-Benchmark Pipeline

1. Merge LoRA adapter into 16-bit base weights and export to GGUF (`Q4_K_M`) via Unsloth / `llama.cpp` `llama-quantize`:
   ```bash
   llama-quantize pocket-tutor-qwen3-1.7b-f16.gguf pocket-tutor-qwen3-1.7b-Q4_K_M.gguf Q4_K_M
   ```
2. Register local GGUF in Ollama via a `Modelfile` (`FROM ./pocket-tutor-qwen3-1.7b-Q4_K_M.gguf`) and run:
   ```powershell
   ollama create pocket-qwen3-1.7b -f Modelfile
   python benchmark/run_benchmark.py pocket-qwen3-1.7b
   python benchmark/compare_models.py --write-report
   ```
3. Ship the fine-tuned GGUF **only** if it beats the base model AND clears every Phase 0 gate metric without regressing false positives above `10%`.
