#!/usr/bin/env python3
"""
Validate `eval/eval.jsonl` (or any compatible JSONL evaluation file) against:
1. Schema rules in `eval/schema.md`
2. Taxonomy IDs in `explanations/error_types.json`
3. Zero exact/normalized leakage against few-shot examples in `prompts/correction.md`
4. Zero duplicate input sentences
"""

from __future__ import annotations

import argparse
import collections
import json
import re
import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
ALLOWED_LEVELS = {"A1", "A2", "B1", "B2", "C1"}


def load_allowed_types(path: Path) -> set[str]:
    data = json.loads(path.read_text(encoding="utf-8"))
    return {item["id"] for item in data["error_types"]}


def load_fewshot_inputs(prompt_path: Path) -> set[str]:
    text = prompt_path.read_text(encoding="utf-8")
    inputs = set()
    for match in re.finditer(r"^Input:\s*(.+)$", text, flags=re.MULTILINE):
        val = match.group(1).strip()
        if val and val != "{{sentence}}":
            inputs.add(val.lower())
    return inputs


def main() -> int:
    parser = argparse.ArgumentParser(description="Validate evaluation JSONL file.")
    parser.add_argument(
        "--eval",
        type=Path,
        default=REPO_ROOT / "eval" / "eval.jsonl",
        help="Path to JSONL evaluation file",
    )
    parser.add_argument(
        "--taxonomy",
        type=Path,
        default=REPO_ROOT / "explanations" / "error_types.json",
        help="Path to error_types.json",
    )
    parser.add_argument(
        "--prompt",
        type=Path,
        default=REPO_ROOT / "prompts" / "correction.md",
        help="Path to correction.md",
    )
    args = parser.parse_args()

    allowed_types = load_allowed_types(args.taxonomy)
    fewshot_inputs = load_fewshot_inputs(args.prompt)

    seen_ids: set[str] = set()
    seen_texts: set[str] = set()
    type_counts: collections.Counter[str] = collections.Counter()
    level_counts: collections.Counter[str] = collections.Counter()
    source_counts: collections.Counter[str] = collections.Counter()

    errors_found: list[str] = []
    total = 0
    err_count = 0
    ok_count = 0

    with args.eval.open("r", encoding="utf-8") as fh:
        for line_no, raw in enumerate(fh, start=1):
            line = raw.strip()
            if not line:
                continue
            total += 1
            try:
                rec = json.loads(line)
            except json.JSONDecodeError as exc:
                errors_found.append(f"Line {line_no}: invalid JSON ({exc})")
                continue

            req = {"id", "text", "has_error", "corrected", "error_types", "level", "source", "license"}
            missing = req - set(rec.keys())
            if missing:
                errors_found.append(f"Line {line_no}: missing keys {sorted(missing)}")
                continue

            rid = rec["id"]
            if rid in seen_ids:
                errors_found.append(f"Line {line_no}: duplicate id '{rid}'")
            seen_ids.add(rid)

            txt = rec["text"].strip()
            norm_txt = " ".join(txt.lower().split())
            if norm_txt in seen_texts:
                errors_found.append(f"Line {line_no} ({rid}): duplicate text '{txt}'")
            seen_texts.add(norm_txt)

            if txt.lower() in fewshot_inputs:
                errors_found.append(f"Line {line_no} ({rid}): leaks few-shot example '{txt}'")

            if rec["level"] not in ALLOWED_LEVELS:
                errors_found.append(f"Line {line_no} ({rid}): invalid level '{rec['level']}'")
            level_counts[rec["level"]] += 1

            if not str(rec["source"]).strip() or not str(rec["license"]).strip():
                errors_found.append(f"Line {line_no} ({rid}): empty source or license")
            source_counts[rec["source"]] += 1

            if rec["has_error"]:
                err_count += 1
                if rec["corrected"] == rec["text"]:
                    errors_found.append(f"Line {line_no} ({rid}): has_error=true but corrected==text")
                if not rec["error_types"]:
                    errors_found.append(f"Line {line_no} ({rid}): has_error=true but error_types empty")
                for et in rec["error_types"]:
                    if et not in allowed_types:
                        errors_found.append(f"Line {line_no} ({rid}): unknown error_type '{et}'")
                    type_counts[et] += 1
            else:
                ok_count += 1
                if rec["corrected"] != rec["text"]:
                    errors_found.append(f"Line {line_no} ({rid}): has_error=false but corrected!=text")
                if rec["error_types"] != []:
                    errors_found.append(f"Line {line_no} ({rid}): has_error=false but error_types not empty")

    if errors_found:
        print(f"VALIDATION FAILED ({len(errors_found)} issues):", file=sys.stderr)
        for msg in errors_found[:30]:
            print(f"  - {msg}", file=sys.stderr)
        return 1

    print(f"VALIDATED {args.eval}: {total} items ({err_count} error, {ok_count} correct)")
    print("Sources:", dict(source_counts))
    print("CEFR levels:", dict(sorted(level_counts.items())))
    print("Per-error-type counts:")
    for et in sorted(allowed_types):
        print(f"  {et:<28}: {type_counts[et]}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
