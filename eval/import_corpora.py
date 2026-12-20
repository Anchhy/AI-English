#!/usr/bin/env python3
"""
Local Corpus Importer (`eval/import_corpora.py`)

Converts external public corpora downloaded locally under `data/raw/` (gitignored)
and consented real Khmer learner CSV files into `eval/schema.md`-compliant JSONL
without mixing unverified or non-redistributable sentences into Git by accident.

Supported inputs:
  1. BEA-2019 W&I+LOCNESS ERRANT `.m2` files (`--wi-m2 data/raw/wi_locness/A.dev.gold.bea19.m2 ...`)
  2. JFLEG parallel source + 4 reference files (`--jfleg-dir data/raw/jfleg`)
  3. Consented real Khmer learner CSV (`--khmer-csv data/raw/khmer_learners.csv`)
  4. Base synthetic JSONL (`--base-eval eval/eval.jsonl`)

Writes merged local benchmark file to `data/raw/eval_full_local.jsonl` by default.
"""

from __future__ import annotations

import argparse
import csv
import json
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parent.parent

# Map ERRANT tags (M:/R:/U: prefixes stripped or matched) to our 15 error_types.
ERRANT_TO_TAXONOMY: dict[str, str] = {
    "M:DET": "missing_article",
    "R:DET": "wrong_article",
    "U:DET": "wrong_article",
    "R:VERB:TENSE": "verb_tense",
    "M:VERB:TENSE": "verb_tense",
    "U:VERB:TENSE": "verb_tense",
    "R:VERB:SVA": "subject_verb_agreement",
    "R:PREP": "preposition",
    "M:PREP": "preposition",
    "U:PREP": "preposition",
    "R:WO": "word_order",
    "R:NOUN:NUM": "plural_noun",
    "R:NOUN:INFL": "plural_noun",
    "R:PRON": "pronoun_form",
    "M:PRON": "pronoun_form",
    "U:PRON": "pronoun_form",
    "R:SPELL": "spelling",
    "R:ORTH": "capitalization_punctuation",
    "R:PUNCT": "capitalization_punctuation",
    "M:PUNCT": "capitalization_punctuation",
    "U:PUNCT": "capitalization_punctuation",
    "R:NOUN": "word_choice",
    "R:VERB": "word_choice",
    "R:ADJ": "word_choice",
    "R:ADV": "word_choice",
    "R:VERB:FORM": "modal_verb",
}

BE_FORMS = {"am", "is", "are", "was", "were", "be", "been", "being"}
AUX_FORMS = {"do", "does", "did", "have", "has", "had"}
MODAL_FORMS = {"can", "could", "will", "would", "shall", "should", "must", "may", "might"}


def map_errant_tag(tag: str, replacement: str) -> str | None:
    if tag in ("noop", "UNK", ""):
        return None
    rep_lower = replacement.strip().lower()
    if tag in ("M:VERB", "M:VERB:FORM"):
        if rep_lower in BE_FORMS:
            return "missing_verb_be"
        if rep_lower in AUX_FORMS:
            return "missing_auxiliary"
        if rep_lower in MODAL_FORMS:
            return "modal_verb"
    if tag in ERRANT_TO_TAXONOMY:
        return ERRANT_TO_TAXONOMY[tag]
    return "other"


def apply_m2_edits(tokens: list[str], edits: list[tuple[int, int, str, str]]) -> tuple[str, list[str]]:
    if not edits:
        return " ".join(tokens), []
    out_tokens = list(tokens)
    mapped_types: list[str] = []
    # Apply spans in reverse token order so indices stay valid.
    for start, end, tag, rep in sorted(edits, key=lambda x: (x[0], x[1]), reverse=True):
        mapped = map_errant_tag(tag, rep)
        if mapped and mapped not in mapped_types:
            mapped_types.insert(0, mapped)
        rep_tokens = rep.split() if rep else []
        out_tokens[start:end] = rep_tokens
    # Tidy space before common punctuation marks from tokenized M2 text.
    detok = " ".join(out_tokens)
    for punct in (".", ",", "?", "!", ";", ":", "n't", "'s", "'re", "'ve", "'ll", "'d", "'m"):
        detok = detok.replace(f" {punct}", punct)
    return detok.strip(), mapped_types


def parse_wi_m2(m2_path: Path, default_level: str, max_items: int) -> list[dict[str, Any]]:
    records: list[dict[str, Any]] = []
    raw_blocks = m2_path.read_text(encoding="utf-8").strip().split("\n\n")
    for idx, block in enumerate(raw_blocks, start=1):
        if max_items and len(records) >= max_items:
            break
        lines = [ln.strip() for ln in block.splitlines() if ln.strip()]
        if not lines or not lines[0].startswith("S "):
            continue
        tokens = lines[0][2:].split()
        edits: list[tuple[int, int, str, str]] = []
        for aline in lines[1:]:
            if not aline.startswith("A "):
                continue
            parts = aline[2:].split("|||")
            if len(parts) < 6:
                continue
            annotator = parts[5].strip()
            if annotator != "0":
                continue
            span = parts[0].split()
            start, end = int(span[0]), int(span[1])
            tag = parts[1].strip()
            rep = parts[2].strip()
            if start == -1 and end == -1:
                continue
            edits.append((start, end, tag, rep))

        orig_text, _ = apply_m2_edits(tokens, [])
        corr_text, error_types = apply_m2_edits(tokens, edits)
        has_error = bool(edits) and (corr_text != orig_text)
        records.append(
            {
                "id": f"wi-{m2_path.stem}-{idx:04d}",
                "text": orig_text,
                "has_error": has_error,
                "corrected": corr_text if has_error else orig_text,
                "error_types": error_types if has_error else [],
                "level": default_level,
                "source": f"wi_locness_bea2019:{m2_path.name}",
                "license": "W&I+LOCNESS BEA-2019 Research/Non-Commercial Terms (keep in data/raw/)",
            }
        )
    return records


def parse_jfleg(jfleg_dir: Path, split: str, max_items: int) -> list[dict[str, Any]]:
    src_path = jfleg_dir / split / f"{split}.src"
    ref0_path = jfleg_dir / split / f"{split}.ref0"
    if not src_path.exists() or not ref0_path.exists():
        raise FileNotFoundError(f"Expected {src_path} and {ref0_path}")
    src_lines = src_path.read_text(encoding="utf-8").splitlines()
    ref_lines = ref0_path.read_text(encoding="utf-8").splitlines()
    records: list[dict[str, Any]] = []
    for idx, (src, ref) in enumerate(zip(src_lines, ref_lines), start=1):
        if max_items and len(records) >= max_items:
            break
        s, r = src.strip(), ref.strip()
        if not s or not r:
            continue
        has_error = s != r
        records.append(
            {
                "id": f"jfleg-{split}-{idx:04d}",
                "text": s,
                "has_error": has_error,
                "corrected": r if has_error else s,
                "error_types": ["other"] if has_error else [],
                "level": "B1",
                "source": f"jfleg:{split}",
                "license": "CC-BY-NC-SA-4.0 (keep in data/raw/ for non-commercial eval)",
            }
        )
    return records


def parse_khmer_csv(csv_path: Path) -> list[dict[str, Any]]:
    records: list[dict[str, Any]] = []
    with csv_path.open("r", encoding="utf-8-sig", newline="") as fh:
        reader = csv.DictReader(fh)
        for idx, row in enumerate(reader, start=1):
            text = (row.get("text") or "").strip()
            if not text:
                continue
            consent = (row.get("consent_confirmed") or "").strip().lower()
            if consent not in ("yes", "true", "1"):
                raise ValueError(
                    f"Row {idx} in {csv_path} does not have consent_confirmed=yes"
                )
            corrected = (row.get("corrected") or text).strip()
            has_error = (row.get("has_error") or "").strip().lower() in ("true", "yes", "1")
            raw_types = (row.get("error_types") or "").strip()
            etypes = [t.strip() for t in raw_types.split("|") if t.strip()] if has_error else []
            level = (row.get("level") or "B1").strip().upper()
            records.append(
                {
                    "id": (row.get("id") or f"khmer-real-{idx:03d}").strip(),
                    "text": text,
                    "has_error": has_error,
                    "corrected": corrected if has_error else text,
                    "error_types": etypes,
                    "level": level,
                    "source": "khmer_learner_optin",
                    "license": "Learner Written Consent (anonymized)",
                }
            )
    return records


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Merge synthetic base eval + local W&I+LOCNESS / JFLEG / real Khmer CSV into local JSONL."
    )
    parser.add_argument(
        "--base-eval",
        type=Path,
        default=REPO_ROOT / "eval" / "eval.jsonl",
        help="Base synthetic eval JSONL",
    )
    parser.add_argument(
        "--wi-m2",
        nargs="*",
        default=[],
        help="Paths to W&I+LOCNESS .m2 files (optional level suffix e.g. path/A.dev.m2)",
    )
    parser.add_argument(
        "--jfleg-dir",
        type=Path,
        default=None,
        help="Path to cloned keisks/jfleg directory",
    )
    parser.add_argument(
        "--khmer-csv",
        type=Path,
        default=None,
        help="Path to consented real Khmer learner CSV (see eval/templates/khmer_learner_collection_template.csv)",
    )
    parser.add_argument(
        "--max-per-source",
        type=int,
        default=150,
        help="Max sentences to sample from each external corpus file (default: 150)",
    )
    parser.add_argument(
        "--output",
        type=Path,
        default=REPO_ROOT / "data" / "raw" / "eval_full_local.jsonl",
        help="Destination merged JSONL (defaults to gitignored data/raw/eval_full_local.jsonl)",
    )
    args = parser.parse_args()

    merged: list[dict[str, Any]] = []
    if args.base_eval.exists():
        for line in args.base_eval.read_text(encoding="utf-8").splitlines():
            if line.strip():
                merged.append(json.loads(line))

    for m2_str in args.wi_m2:
        m2_path = Path(m2_str)
        stem_upper = m2_path.name.upper()
        lvl = "A2" if stem_upper.startswith("A.") else ("B1" if stem_upper.startswith("B.") else "C1")
        merged.extend(parse_wi_m2(m2_path, default_level=lvl, max_items=args.max_per_source))

    if args.jfleg_dir:
        merged.extend(parse_jfleg(args.jfleg_dir, split="dev", max_items=args.max_per_source))

    if args.khmer_csv:
        merged.extend(parse_khmer_csv(args.khmer_csv))

    args.output.parent.mkdir(parents=True, exist_ok=True)
    with args.output.open("w", encoding="utf-8") as fh:
        for rec in merged:
            fh.write(json.dumps(rec, ensure_ascii=False) + "\n")

    err_total = sum(1 for r in merged if r["has_error"])
    ok_total = len(merged) - err_total
    print(f"Wrote {len(merged)} items ({err_total} error, {ok_total} clean) -> {args.output}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
