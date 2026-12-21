# Phase 2 Pilot & QLoRA Fine-Tune Pipeline (`pilot/`, `finetune/`)

Used **only** if a base quantized candidate misses the Phase 0 Exit Gate (`>= 85%` catch rate, `<= 10%` false-positive rate, no error category `< 70%`) or if the Week 12–13 Khmer learner pilot uncovers recurring L1 failure modes.

## Step 1: Triage Opt-In Pilot Exports (Week 13)

```powershell
python pilot/analyze_pilot_reports.py --self-test
python pilot/analyze_pilot_reports.py --input-dir data/raw/pilot_exports
```

## Step 2: Prepare Commercially Safe, Leak-Free ChatML Dataset (Week 14)

`prepare_dataset.py` automatically blocks non-commercial datasets (`JFLEG`, `W&I+LOCNESS`) and strips any sentence overlapping `eval/eval.jsonl`:

```powershell
python finetune/prepare_dataset.py --self-test
python finetune/prepare_dataset.py --input data/raw/curated_permissive_1000.jsonl
```

## Step 3: Train 4-Bit QLoRA & Export `Q4_K_M` GGUF (6 GB RTX 4050 Ready)

```powershell
python finetune/train_qlora_unsloth.py --dry-run
python finetune/train_qlora_unsloth.py --base-model unsloth/Qwen3-1.7B-unsloth-bnb-4bit
```

Then register the exported GGUF in Ollama and re-run `python benchmark/run_benchmark.py pocket-qwen3-1.7b` to verify it clears all three exit gates before publishing to the mobile CDN manifest.
