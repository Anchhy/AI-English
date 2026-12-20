# Grammar Correction Benchmark (`benchmark/`)

`run_benchmark.py` evaluates local candidate LLMs served via **Ollama** against `eval/eval.jsonl` using `prompts/correction.md` and a strict JSON output schema matching `prompts/correction.gbnf`.

## Phase 0 Exit Gate Criteria

To ship in the mobile app without QLoRA fine-tuning, a quantized candidate model must achieve on the full evaluation set:
- **Overall Error Catch Rate:** `>= 85%`
- **False-Positive Rate (on already-correct sentences):** `<= 10%`
- **Per-Error-Type Floor:** **No individual error type below `70%`**

*(Whitespace- and punctuation-only edits are ignored automatically, matching the mobile app's post-filter.)*

## 1. Dry Run (No Ollama Required)

Validates `eval/eval.jsonl`, `prompts/correction.md`, `explanations/error_types.json`, normalization rules, and summary table rendering without making network calls:

```powershell
python benchmark/run_benchmark.py --dry-run
```

## 2. Install Ollama & Pull Candidate Models

1. Install Ollama from https://ollama.com/download and confirm the server is running:
   ```powershell
   ollama --version
   ```
2. Pull the small on-device candidate models (1.7B–4B tier):
   ```powershell
   ollama pull qwen3:1.7b
   ollama pull qwen3:4b
   ollama pull llama3.2:3b
   ollama pull phi4-mini
   ollama pull gemma3:4b
   ```
   *(Verify each model's current license and Q4_K_M GGUF file size before selecting one for commercial app distribution.)*

## 3. Run the Benchmark

Pass any pulled Ollama model name as a positional argument (or via `--model`):

```powershell
python benchmark/run_benchmark.py qwen3:1.7b --workers 2
python benchmark/run_benchmark.py qwen3:4b --workers 2
python benchmark/run_benchmark.py llama3.2:3b --workers 2
python benchmark/run_benchmark.py phi4-mini --workers 2
python benchmark/run_benchmark.py gemma3:4b --workers 2

# Or pull & benchmark all 5 candidates sequentially and write docs/phase0-benchmark-report.md:
powershell -ExecutionPolicy Bypass -File benchmark/run_all_candidates.ps1

# Compare whatever models have been benchmarked so far:
python benchmark/compare_models.py --write-report
```

### Useful Options

```powershell
# Quick smoke test on the first 10 sentences
python benchmark/run_benchmark.py qwen3:1.7b --limit 10

# Evaluate against an expanded local JSONL file (e.g. with W&I+LOCNESS / JFLEG in data/raw/)
python benchmark/run_benchmark.py qwen3:4b --eval data/raw/eval_full_local.jsonl

# Custom Ollama host/port
python benchmark/run_benchmark.py llama3.2:3b --host http://127.0.0.1:11434
```

## 4. Output Files

Each live run prints a formatted terminal table and writes a detailed JSON report (including every item's raw prediction and per-error-type metrics) to:

```text
benchmark/results/<sanitized_model_name>.json
```

For example, `qwen3:1.7b` writes `benchmark/results/qwen3_1.7b.json`.
