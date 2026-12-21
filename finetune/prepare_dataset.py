#!/usr/bin/env python3
"""
Week 14 QLoRA Training Dataset Builder (`finetune/prepare_dataset.py`).

Enforces two hard safety gates from `docs/qlora-finetune-plan.md`:
  1. Commercial License Gate: rejects any input row sourced from non-commercial
     corpora (`wi_locness`, `bea2019`, `jfleg`, `non-commercial`, `CC-BY-NC`).
  2. Zero Evaluation Leakage Gate: rejects any row whose normalized sentence
     matches any item in `eval/eval.jsonl` (or an extra holdout eval file).

Outputs ChatML `messages` JSONL formatted identically to `prompts/correction.md`.
"""

from __future__ import annotations

import argparse
import json
import sys
import tempfile
import unicodedata
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parent.parent
FORBIDDEN_MARKERS = (
    "wi_locness",
    "bea2019",
    "jfleg",
    "by-nc",
    "non-commercial",
    "noncommercial",
    "research terms",
)


def normalize_sentence(text: str) -> str:
    cleaned = "".join(
        " " if unicodedata.category(ch).startswith("P") else ch.lower()
        for ch in text
    )
    return " ".join(cleaned.split())


def extract_block(md: str, start_marker: str, end_marker: str) -> str:
    s = md.find(start_marker)
    e = md.find(end_marker)
    if s == -1 or e == -1 or e <= s:
        raise ValueError(f"Missing markers {start_marker}..{end_marker}")
    return md[s + len(start_marker) : e].strip()


def is_commercially_safe(record: dict[str, Any]) -> tuple[bool, str]:
    src = str(record.get("source", "")).lower()
    lic = str(record.get("license", "")).lower()
    if not src or not lic:
        return False, "missing source or license"
    combined = f"{src} {lic}"
    for bad in FORBIDDEN_MARKERS:
        if bad in combined:
            return False, f"restricted non-commercial marker '{bad}' in source/license"
    return True, "ok"


def prepare_chatml_records(
    raw_rows: list[dict[str, Any]],
    holdout_norms: set[str],
    system_prompt: str,
    user_template: str,
) -> tuple[list[dict[str, Any]], dict[str, int]]:
    stats = {"accepted": 0, "blocked_license": 0, "blocked_leakage": 0}
    out: list[dict[str, Any]] = []

    for row in raw_rows:
        safe, reason = is_commercially_safe(row)
        if not safe:
            stats["blocked_license"] += 1
            raise PermissionError(
                f"Commercial license guard blocked record '{row.get('id')}': {reason}"
            )

        text = str(row["text"]).strip()
        if normalize_sentence(text) in holdout_norms:
            stats["blocked_leakage"] += 1
            continue

        has_error = bool(row["has_error"])
        corrected = str(row["corrected"]).strip() if has_error else text
        etypes = row.get("error_types") or []
        etype = etypes[0] if (has_error and etypes) else ("other" if has_error else "none")

        target_json = json.dumps(
            {
                "original": text,
                "corrected": corrected,
                "error_type": etype,
            },
            ensure_ascii=False,
        )
        out.append(
            {
                "id": row["id"],
                "messages": [
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": user_template.replace("{{sentence}}", text)},
                    {"role": "assistant", "content": target_json},
                ],
            }
        )
        stats["accepted"] += 1

    return out, stats


def run_self_test(prompt_path: Path, eval_path: Path) -> int:
    raw_md = prompt_path.read_text(encoding="utf-8")
    sys_p = extract_block(raw_md, "<!-- SYSTEM_PROMPT_START -->", "<!-- SYSTEM_PROMPT_END -->")
    usr_t = extract_block(raw_md, "<!-- USER_TEMPLATE_START -->", "<!-- USER_TEMPLATE_END -->")
    eval_rows = [
        json.loads(ln) for ln in eval_path.read_text(encoding="utf-8").splitlines() if ln.strip()
    ]
    holdout = {normalize_sentence(r["text"]) for r in eval_rows}

    # 1. Verify NC dataset is rejected with PermissionError
    nc_row = {
        "id": "bad-nc-1",
        "text": "He go there yesterday.",
        "has_error": True,
        "corrected": "He went there yesterday.",
        "error_types": ["verb_tense"],
        "source": "jfleg:dev",
        "license": "CC-BY-NC-SA-4.0",
    }
    try:
        prepare_chatml_records([nc_row], holdout, sys_p, usr_t)
        raise AssertionError("Expected PermissionError on CC-BY-NC-SA-4.0 data")
    except PermissionError:
        pass

    # 2. Verify eval leakage is stripped while clean permissive sample passes
    leaked_row = {
        **eval_rows[0],
        "id": "leak-1",
        "source": "synthetic",
        "license": "CC0-1.0",
    }
    valid_row = {
        "id": "train-syn-1",
        "text": "My colleague send the wrong spreadsheet five minutes ago.",
        "has_error": True,
        "corrected": "My colleague sent the wrong spreadsheet five minutes ago.",
        "error_types": ["verb_tense"],
        "source": "synthetic",
        "license": "CC0-1.0",
    }
    out, stats = prepare_chatml_records([leaked_row, valid_row], holdout, sys_p, usr_t)
    assert len(out) == 1 and stats["blocked_leakage"] == 1 and stats["accepted"] == 1
    print("finetune/prepare_dataset.py self-test (license gate + leakage gate): PASS")
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="Prepare license-safe QLoRA training JSONL.")
    parser.add_argument("--input", type=Path, help="Permissive raw correction pairs JSONL")
    parser.add_argument(
        "--output",
        type=Path,
        default=REPO_ROOT / "data" / "raw" / "qlora_train_chatml.jsonl",
    )
    parser.add_argument("--eval", type=Path, default=REPO_ROOT / "eval" / "eval.jsonl")
    parser.add_argument("--prompt", type=Path, default=REPO_ROOT / "prompts" / "correction.md")
    parser.add_argument("--self-test", action="store_true")
    args = parser.parse_args()

    if args.self_test:
        return run_self_test(args.prompt, args.eval)

    if not args.input or not args.input.exists():
        print("Pass --input <permissive_pairs.jsonl> or --self-test.", file=sys.stderr)
        return 1

    raw_md = args.prompt.read_text(encoding="utf-8")
    sys_p = extract_block(raw_md, "<!-- SYSTEM_PROMPT_START -->", "<!-- SYSTEM_PROMPT_END -->")
    usr_t = extract_block(raw_md, "<!-- USER_TEMPLATE_START -->", "<!-- USER_TEMPLATE_END -->")
    holdout = {
        normalize_sentence(json.loads(ln)["text"])
        for ln in args.eval.read_text(encoding="utf-8").splitlines()
        if ln.strip()
    }
    in_rows = [
        json.loads(ln) for ln in args.input.read_text(encoding="utf-8").splitlines() if ln.strip()
    ]
    out, stats = prepare_chatml_records(in_rows, holdout, sys_p, usr_t)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    with args.output.open("w", encoding="utf-8") as fh:
        for r in out:
            fh.write(json.dumps(r, ensure_ascii=False) + "\n")
    print(f"Wrote {len(out)} ChatML examples to {args.output} ({stats})")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
