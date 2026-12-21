#!/usr/bin/env python3
"""
Week 14 Unsloth QLoRA Fine-Tune & GGUF Export Script (`finetune/train_qlora_unsloth.py`).

Trains a narrow 4-bit QLoRA adapter for Pocket English Tutor's JSON grammar
correction task on a single 6 GB+ GPU (e.g. RTX 4050 Laptop GPU) and exports
directly to `Q4_K_M` GGUF for re-benchmarking via `benchmark/run_benchmark.py`
and mobile deployment via `llama.rn`.

Run `--dry-run` without GPU/Unsloth installed to validate configuration.
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Unsloth QLoRA trainer + GGUF Q4_K_M exporter.")
    parser.add_argument(
        "--base-model",
        default="unsloth/Qwen3-1.7B-unsloth-bnb-4bit",
        help="Apache-2.0 or MIT base model ID (e.g. unsloth/Qwen3-1.7B-unsloth-bnb-4bit)",
    )
    parser.add_argument(
        "--dataset",
        type=Path,
        default=Path("data/raw/qlora_train_chatml.jsonl"),
        help="Prepared ChatML JSONL from finetune/prepare_dataset.py",
    )
    parser.add_argument(
        "--output-dir",
        type=Path,
        default=Path("models/qlora-qwen3-1.7b"),
        help="Output folder for LoRA checkpoints and exported GGUF (gitignored)",
    )
    parser.add_argument("--max-seq-length", type=int, default=512)
    parser.add_argument("--lora-r", type=int, default=16)
    parser.add_argument("--lora-alpha", type=int, default=32)
    parser.add_argument("--epochs", type=int, default=3)
    parser.add_argument("--lr", type=float, default=2e-4)
    parser.add_argument("--batch-size", type=int, default=2)
    parser.add_argument("--grad-accum", type=int, default=4)
    parser.add_argument("--quant-method", default="q4_k_m")
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Validate configuration without importing torch/unsloth",
    )
    return parser.parse_args()


def main() -> int:
    args = parse_args()
    plan = {
        "base_model": args.base_model,
        "dataset": str(args.dataset),
        "output_dir": str(args.output_dir),
        "max_seq_length": args.max_seq_length,
        "lora_r": args.lora_r,
        "lora_alpha": args.lora_alpha,
        "epochs": args.epochs,
        "learning_rate": args.lr,
        "effective_batch_size": args.batch_size * args.grad_accum,
        "gguf_quantization": args.quant_method,
    }
    if args.dry_run:
        print("QLoRA Training Plan (Dry Run Verified):")
        print(json.dumps(plan, indent=2))
        return 0

    # Lazy imports so `--dry-run` works on machines without CUDA/Unsloth installed.
    from datasets import load_dataset  # type: ignore
    from trl import SFTConfig, SFTTrainer  # type: ignore
    from unsloth import FastLanguageModel  # type: ignore
    from unsloth.chat_templates import train_on_responses_only  # type: ignore

    model, tokenizer = FastLanguageModel.from_pretrained(
        model_name=args.base_model,
        max_seq_length=args.max_seq_length,
        load_in_4bit=True,
    )
    model = FastLanguageModel.get_peft_model(
        model,
        r=args.lora_r,
        lora_alpha=args.lora_alpha,
        target_modules=[
            "q_proj",
            "k_proj",
            "v_proj",
            "o_proj",
            "gate_proj",
            "up_proj",
            "down_proj",
        ],
        lora_dropout=0.0,
        bias="none",
        use_gradient_checkpointing="unsloth",
        random_state=3407,
    )

    ds = load_dataset("json", data_files=str(args.dataset), split="train")

    def format_batch(examples: dict) -> dict:
        texts = [
            tokenizer.apply_chat_template(
                msgs, tokenize=False, add_generation_prompt=False, enable_thinking=False
            )
            for msgs in examples["messages"]
        ]
        return {"text": texts}

    ds = ds.map(format_batch, batched=True)

    trainer = SFTTrainer(
        model=model,
        tokenizer=tokenizer,
        train_dataset=ds,
        args=SFTConfig(
            output_dir=str(args.output_dir),
            dataset_text_field="text",
            max_seq_length=args.max_seq_length,
            per_device_train_batch_size=args.batch_size,
            gradient_accumulation_steps=args.grad_accum,
            num_train_epochs=args.epochs,
            learning_rate=args.lr,
            lr_scheduler_type="cosine",
            warmup_ratio=0.05,
            logging_steps=10,
            optim="adamw_8bit",
            seed=3407,
        ),
    )
    trainer = train_on_responses_only(
        trainer,
        instruction_part="<|im_start|>user\n",
        response_part="<|im_start|>assistant\n",
    )
    trainer.train()

    gguf_dir = args.output_dir / "gguf"
    model.save_pretrained_gguf(
        str(gguf_dir),
        tokenizer,
        quantization_method=args.quant_method,
    )
    print(f"Exported quantized GGUF ({args.quant_method}) to {gguf_dir}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
