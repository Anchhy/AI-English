#!/usr/bin/env python3
"""
Pocket English Tutor — Local Ollama Grammar Correction Benchmark.

Reads `eval/eval.jsonl`, runs each sentence through a local Ollama model using
`prompts/correction.md` and a JSON schema aligned with `prompts/correction.gbnf`,
computes overall and per-error-type catch rates plus the false-positive rate on
correct sentences (ignoring whitespace- and punctuation-only differences), prints
a summary table, and writes results to `benchmark/results/<model>.json`.
"""

from __future__ import annotations

import argparse
import concurrent.futures
import datetime as dt
import json
import re
import statistics
import sys
import time
import unicodedata
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parent.parent
DEFAULT_EVAL_PATH = REPO_ROOT / "eval" / "eval.jsonl"
DEFAULT_PROMPT_PATH = REPO_ROOT / "prompts" / "correction.md"
DEFAULT_TAXONOMY_PATH = REPO_ROOT / "explanations" / "error_types.json"
DEFAULT_RESULTS_DIR = REPO_ROOT / "benchmark" / "results"


def normalize_ws_punct(text: str) -> str:
    """
    Strip Unicode punctuation and collapse whitespace while preserving letter
    case and word characters so whitespace/punctuation-only edits are ignored.
    """
    cleaned = "".join(
        " " if unicodedata.category(ch).startswith("P") else ch
        for ch in text
    )
    return " ".join(cleaned.split())


def extract_block(markdown_text: str, start_marker: str, end_marker: str) -> str:
    start = markdown_text.find(start_marker)
    end = markdown_text.find(end_marker)
    if start == -1 or end == -1 or end <= start:
        raise ValueError(f"Could not find markers {start_marker} .. {end_marker}")
    return markdown_text[start + len(start_marker) : end].strip()


def load_prompt_templates(prompt_path: Path) -> tuple[str, str]:
    raw = prompt_path.read_text(encoding="utf-8")
    system_prompt = extract_block(
        raw, "<!-- SYSTEM_PROMPT_START -->", "<!-- SYSTEM_PROMPT_END -->"
    )
    user_template = extract_block(
        raw, "<!-- USER_TEMPLATE_START -->", "<!-- USER_TEMPLATE_END -->"
    )
    if "{{sentence}}" not in user_template:
        raise ValueError("User prompt template must contain '{{sentence}}'")
    return system_prompt, user_template


def load_allowed_error_types(taxonomy_path: Path) -> list[str]:
    data = json.loads(taxonomy_path.read_text(encoding="utf-8"))
    return [entry["id"] for entry in data["error_types"]]


def load_eval_items(eval_path: Path) -> list[dict[str, Any]]:
    items: list[dict[str, Any]] = []
    with eval_path.open("r", encoding="utf-8") as fh:
        for line_no, line in enumerate(fh, start=1):
            stripped = line.strip()
            if not stripped:
                continue
            try:
                record = json.loads(stripped)
            except json.JSONDecodeError as exc:
                raise ValueError(f"Invalid JSON at {eval_path}:{line_no}: {exc}") from exc
            for key in ("id", "text", "has_error", "corrected", "error_types", "level"):
                if key not in record:
                    raise ValueError(f"Missing '{key}' at {eval_path}:{line_no}")
            items.append(record)
    if not items:
        raise ValueError(f"No evaluation records found in {eval_path}")
    return items


def build_json_schema(error_types: list[str]) -> dict[str, Any]:
    return {
        "type": "object",
        "properties": {
            "original": {"type": "string"},
            "corrected": {"type": "string"},
            "error_type": {
                "type": "string",
                "enum": ["none", *error_types],
            },
        },
        "required": ["original", "corrected", "error_type"],
        "additionalProperties": False,
    }


def sanitize_model_filename(model_name: str) -> str:
    return re.sub(r"[^A-Za-z0-9._-]+", "_", model_name).strip("_") or "model"


def parse_model_json(raw_content: str) -> dict[str, str]:
    content = raw_content.strip()
    # Strip optional <think>...</think> blocks if a reasoning model emitted any.
    content = re.sub(r"<think>.*?</think>", "", content, flags=re.DOTALL).strip()
    if content.startswith("```"):
        content = re.sub(r"^```(?:json)?\s*", "", content)
        content = re.sub(r"\s*```$", "", content)
    match = re.search(r"\{.*\}", content, flags=re.DOTALL)
    candidate = match.group(0) if match else content
    parsed = json.loads(candidate)
    if not isinstance(parsed, dict):
        raise ValueError("Model output JSON is not an object")
    return {
        "original": str(parsed.get("original", "")),
        "corrected": str(parsed.get("corrected", "")),
        "error_type": str(parsed.get("error_type", "")),
    }


def query_ollama(
    host: str,
    model: str,
    system_prompt: str,
    user_prompt: str,
    schema: dict[str, Any],
    timeout_s: float,
) -> tuple[dict[str, str] | None, str, str | None, float]:
    """
    Call Ollama /api/chat with `think: False` (for Qwen3 low-latency parity with
    on-device GBNF decoding). Falls back cleanly if `think` or JSON-schema `format`
    is unsupported by a particular model/version.
    """
    url = f"{host.rstrip('/')}/api/chat"
    attempts = [
        (schema, True),
        (schema, False),
        ("json", False),
    ]
    t_start = time.perf_counter()
    for fmt, send_no_think in attempts:
        payload: dict[str, Any] = {
            "model": model,
            "stream": False,
            "format": fmt,
            "options": {"temperature": 0, "num_predict": 192},
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
        }
        if send_no_think:
            payload["think"] = False

        req = urllib.request.Request(
            url,
            data=json.dumps(payload).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=timeout_s) as resp:
                body = json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as exc:
            err_body = exc.read().decode("utf-8", errors="replace")
            if exc.code == 400 and (send_no_think or fmt != "json"):
                continue
            elapsed_ms = (time.perf_counter() - t_start) * 1000.0
            return None, err_body, f"HTTP {exc.code}: {err_body}", elapsed_ms
        except urllib.error.URLError as exc:
            elapsed_ms = (time.perf_counter() - t_start) * 1000.0
            return None, "", f"Connection error ({url}): {exc.reason}", elapsed_ms

        elapsed_ms = (time.perf_counter() - t_start) * 1000.0
        raw_text = str(body.get("message", {}).get("content", ""))
        try:
            return parse_model_json(raw_text), raw_text, None, elapsed_ms
        except (ValueError, json.JSONDecodeError) as exc:
            return None, raw_text, f"JSON parse failure: {exc}", elapsed_ms

    elapsed_ms = (time.perf_counter() - t_start) * 1000.0
    return None, "", "Exhausted Ollama request formats", elapsed_ms


def simulate_dry_run_prediction(item: dict[str, Any]) -> dict[str, str]:
    if item["has_error"]:
        primary_type = item["error_types"][0] if item["error_types"] else "other"
        return {
            "original": item["text"],
            "corrected": item["corrected"],
            "error_type": primary_type,
        }
    return {
        "original": item["text"],
        "corrected": item["text"] + " ",
        "error_type": "none",
    }


def score_prediction(
    item: dict[str, Any],
    pred: dict[str, str] | None,
    allowed_types: set[str],
) -> dict[str, Any]:
    norm_input = normalize_ws_punct(item["text"])
    norm_gold = normalize_ws_punct(item["corrected"])

    if pred is None:
        return {
            "valid_json": False,
            "effective_flagged": False,
            "effective_error_type": "invalid",
            "caught": False,
            "exact_fix": False,
            "type_match": False,
            "false_positive": False,
            "ignored_trivial_diff": False,
        }

    pred_corrected = pred["corrected"]
    pred_type = pred["error_type"]
    valid_type = pred_type in (allowed_types | {"none"})
    norm_pred = normalize_ws_punct(pred_corrected)

    # Ignore whitespace- and punctuation-only edits (mirrors mobile app guard).
    has_substantive_edit = norm_pred != norm_input
    ignored_trivial_diff = (pred_corrected != item["text"]) and (not has_substantive_edit)

    # If the model only tweaked punctuation/whitespace, drop the correction.
    effective_type = pred_type if has_substantive_edit else "none"
    if has_substantive_edit and effective_type == "none":
        effective_type = "other"
    effective_flagged = has_substantive_edit and (effective_type != "none")

    if item["has_error"]:
        caught = effective_flagged
        exact_fix = caught and (norm_pred == norm_gold)
        type_match = caught and (effective_type in item["error_types"])
        false_positive = False
    else:
        caught = False
        exact_fix = norm_pred == norm_gold
        type_match = effective_type == "none"
        false_positive = has_substantive_edit

    return {
        "valid_json": valid_type,
        "effective_flagged": effective_flagged,
        "effective_error_type": effective_type,
        "caught": caught,
        "exact_fix": exact_fix,
        "type_match": type_match,
        "false_positive": false_positive,
        "ignored_trivial_diff": ignored_trivial_diff,
    }


def pct(numerator: int, denominator: int) -> float:
    return round((100.0 * numerator / denominator), 2) if denominator else 0.0


def print_report(summary: dict[str, Any]) -> None:
    mode_tag = " [DRY RUN - SIMULATED]" if summary["dry_run"] else ""
    print(f"\n=== Pocket English Tutor Benchmark: {summary['model']}{mode_tag} ===")
    print(
        f"Items: {summary['total_items']} "
        f"({summary['error_items']} error, {summary['clean_items']} correct) | "
        f"Wall time: {summary['elapsed_seconds']:.2f}s | "
        f"Avg/item: {summary['avg_latency_ms']:.1f}ms"
    )
    print("-" * 78)
    print(
        f"{'Overall Metric':<36} | {'Count':>11} | {'Rate':>9} | {'Phase 0 Gate':>14}"
    )
    print("-" * 78)
    print(
        f"{'Error Catch Rate (detected + edited)':<36} | "
        f"{summary['caught_count']:>5}/{summary['error_items']:<5} | "
        f"{summary['overall_catch_rate_pct']:>8.2f}% | {'>= 85.00%':>14}"
    )
    print(
        f"{'Exact Reference Fix Rate (ws/punct)':<36} | "
        f"{summary['exact_fix_count']:>5}/{summary['error_items']:<5} | "
        f"{summary['exact_fix_rate_pct']:>8.2f}% | {'(diagnostic)':>14}"
    )
    print(
        f"{'Error-Type Classification Match':<36} | "
        f"{summary['type_match_count']:>5}/{summary['error_items']:<5} | "
        f"{summary['type_match_rate_pct']:>8.2f}% | {'(diagnostic)':>14}"
    )
    print(
        f"{'False-Positive Rate (clean items)':<36} | "
        f"{summary['false_positive_count']:>5}/{summary['clean_items']:<5} | "
        f"{summary['false_positive_rate_pct']:>8.2f}% | {'<= 10.00%':>14}"
    )
    if summary["failed_requests"]:
        print(
            f"{'Failed / Invalid JSON Responses':<36} | "
            f"{summary['failed_requests']:>5}/{summary['total_items']:<5} | "
            f"{pct(summary['failed_requests'], summary['total_items']):>8.2f}% | {'0 expected':>14}"
        )
    print("-" * 78)
    print(
        f"{'Per-Error-Type Breakdown':<28} | {'Caught':>9} | {'Catch %':>8} | "
        f"{'Exact %':>8} | {'Type ID %':>9}"
    )
    print("-" * 78)
    for err_type, stats in summary["per_error_type"].items():
        total = stats["total"]
        print(
            f"{err_type:<28} | "
            f"{stats['caught']:>4}/{total:<4} | "
            f"{stats['catch_rate_pct']:>7.2f}% | "
            f"{stats['exact_fix_rate_pct']:>7.2f}% | "
            f"{stats['type_match_rate_pct']:>8.2f}%"
        )
    print("-" * 78)
    gate_str = "PASS" if summary["passes_phase0_gate"] else "FAIL"
    print(
        f"Worst category: {summary['min_category_name']} "
        f"({summary['min_category_catch_rate_pct']:.2f}%)"
    )
    print(f"Phase 0 Exit Gate (>=85% catch, <=10% FP, all types >=70%): {gate_str}\n")


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Benchmark a local Ollama model on eval/eval.jsonl."
    )
    parser.add_argument(
        "model_pos",
        nargs="?",
        metavar="MODEL",
        help="Ollama model tag (e.g. qwen3:1.7b, qwen3:4b, llama3.2:3b, phi4-mini)",
    )
    parser.add_argument(
        "--model",
        "-m",
        dest="model_flag",
        help="Ollama model tag (alternative flag form)",
    )
    parser.add_argument(
        "--host",
        default="http://localhost:11434",
        help="Ollama server URL (default: http://localhost:11434)",
    )
    parser.add_argument(
        "--eval",
        type=Path,
        default=DEFAULT_EVAL_PATH,
        help="Path to evaluation JSONL file (default: eval/eval.jsonl)",
    )
    parser.add_argument(
        "--prompt",
        type=Path,
        default=DEFAULT_PROMPT_PATH,
        help="Path to correction prompt markdown (default: prompts/correction.md)",
    )
    parser.add_argument(
        "--taxonomy",
        type=Path,
        default=DEFAULT_TAXONOMY_PATH,
        help="Path to error_types.json (default: explanations/error_types.json)",
    )
    parser.add_argument(
        "--results-dir",
        type=Path,
        default=DEFAULT_RESULTS_DIR,
        help="Directory for JSON result reports (default: benchmark/results)",
    )
    parser.add_argument(
        "--limit",
        type=int,
        default=0,
        help="Optional max number of items to evaluate (0 = all)",
    )
    parser.add_argument(
        "--workers",
        type=int,
        default=2,
        help="Concurrent request workers for Ollama (default: 2)",
    )
    parser.add_argument(
        "--timeout",
        type=float,
        default=90.0,
        help="Per-request HTTP timeout in seconds (default: 90)",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Validate dataset, prompt, schema, and scoring pipeline without calling Ollama",
    )
    parser.add_argument(
        "--save-dry-run",
        action="store_true",
        help="Also write benchmark/results/<model>.json during --dry-run",
    )
    args = parser.parse_args(argv)
    args.model = args.model_flag or args.model_pos or ("dry-run" if args.dry_run else None)
    if not args.model:
        parser.error(
            "Model name is required (e.g. `python benchmark/run_benchmark.py qwen3:1.7b` "
            "or pass `--dry-run`)."
        )
    return args


def main(argv: list[str] | None = None) -> int:
    args = parse_args(argv)

    error_type_list = load_allowed_error_types(args.taxonomy)
    allowed_set = set(error_type_list)
    system_prompt, user_template = load_prompt_templates(args.prompt)
    schema = build_json_schema(error_type_list)
    items = load_eval_items(args.eval)
    if args.limit > 0:
        items = items[: args.limit]

    # Warm-up / connectivity check on item 0 before spinning up worker pool.
    if not args.dry_run:
        first_prompt = user_template.replace("{{sentence}}", items[0]["text"])
        _, _, probe_err, _ = query_ollama(
            host=args.host,
            model=args.model,
            system_prompt=system_prompt,
            user_prompt=first_prompt,
            schema=schema,
            timeout_s=args.timeout,
        )
        if probe_err and ("Connection error" in probe_err or "HTTP 404" in probe_err):
            print(f"ERROR: Ollama check failed for '{args.model}' at {args.host}: {probe_err}", file=sys.stderr)
            return 2

    def eval_one(idx_item: tuple[int, dict[str, Any]]) -> tuple[int, dict[str, Any], dict[str, str] | None, str, str | None, float]:
        idx, item = idx_item
        user_prompt = user_template.replace("{{sentence}}", item["text"])
        if args.dry_run:
            pred = simulate_dry_run_prediction(item)
            return idx, item, pred, json.dumps(pred, ensure_ascii=False), None, 0.0
        pred, raw_text, req_error, latency_ms = query_ollama(
            host=args.host,
            model=args.model,
            system_prompt=system_prompt,
            user_prompt=user_prompt,
            schema=schema,
            timeout_s=args.timeout,
        )
        return idx, item, pred, raw_text, req_error, latency_ms

    t0 = time.perf_counter()
    workers = 1 if args.dry_run else max(1, args.workers)
    ordered_outputs: list[tuple[dict[str, Any], dict[str, str] | None, str, str | None, float] | None] = [None] * len(items)

    with concurrent.futures.ThreadPoolExecutor(max_workers=workers) as pool:
        futures = [pool.submit(eval_one, (i, it)) for i, it in enumerate(items)]
        completed = 0
        for fut in concurrent.futures.as_completed(futures):
            idx, item, pred, raw_text, req_error, latency_ms = fut.result()
            ordered_outputs[idx] = (item, pred, raw_text, req_error, latency_ms)
            completed += 1
            if (not args.dry_run) and (completed % 50 == 0 or completed == len(items)):
                print(f"  [{args.model}] {completed}/{len(items)} evaluated...", flush=True)

    elapsed = time.perf_counter() - t0

    per_type: dict[str, dict[str, Any]] = {
        et: {"total": 0, "caught": 0, "exact_fix": 0, "type_match": 0}
        for et in error_type_list
    }
    detailed_records: list[dict[str, Any]] = []
    latencies_ms: list[float] = []
    error_items = 0
    clean_items = 0
    caught_count = 0
    exact_fix_count = 0
    type_match_count = 0
    false_positive_count = 0
    failed_requests = 0

    for entry in ordered_outputs:
        assert entry is not None
        item, pred, raw_text, req_error, latency_ms = entry
        latencies_ms.append(latency_ms)
        if pred is None:
            failed_requests += 1

        scored = score_prediction(item, pred, allowed_set)
        if item["has_error"]:
            error_items += 1
            if scored["caught"]:
                caught_count += 1
            if scored["exact_fix"]:
                exact_fix_count += 1
            if scored["type_match"]:
                type_match_count += 1
            for et in item["error_types"]:
                if et not in per_type:
                    per_type[et] = {"total": 0, "caught": 0, "exact_fix": 0, "type_match": 0}
                per_type[et]["total"] += 1
                if scored["caught"]:
                    per_type[et]["caught"] += 1
                if scored["exact_fix"]:
                    per_type[et]["exact_fix"] += 1
                if scored["type_match"]:
                    per_type[et]["type_match"] += 1
        else:
            clean_items += 1
            if scored["false_positive"]:
                false_positive_count += 1

        detailed_records.append(
            {
                "id": item["id"],
                "level": item["level"],
                "has_error": item["has_error"],
                "gold_error_types": item["error_types"],
                "text": item["text"],
                "gold_corrected": item["corrected"],
                "prediction": pred,
                "latency_ms": round(latency_ms, 1),
                "raw_response": raw_text if req_error else None,
                "request_error": req_error,
                **scored,
            }
        )

    per_type_summary: dict[str, dict[str, Any]] = {}
    all_types_above_70 = True
    min_cat_name = "n/a"
    min_cat_pct = 100.0
    for et, stats in per_type.items():
        tot = stats["total"]
        catch_pct = pct(stats["caught"], tot)
        if tot > 0:
            if catch_pct < 70.0:
                all_types_above_70 = False
            if catch_pct <= min_cat_pct:
                min_cat_pct = catch_pct
                min_cat_name = et
        per_type_summary[et] = {
            **stats,
            "catch_rate_pct": catch_pct,
            "exact_fix_rate_pct": pct(stats["exact_fix"], tot),
            "type_match_rate_pct": pct(stats["type_match"], tot),
        }

    overall_catch_pct = pct(caught_count, error_items)
    fp_pct = pct(false_positive_count, clean_items)
    passes_gate = (
        overall_catch_pct >= 85.0
        and fp_pct <= 10.0
        and all_types_above_70
        and failed_requests == 0
    )

    summary: dict[str, Any] = {
        "model": args.model,
        "dry_run": args.dry_run,
        "timestamp_utc": dt.datetime.now(dt.timezone.utc).isoformat(),
        "eval_path": str(args.eval),
        "prompt_path": str(args.prompt),
        "total_items": len(items),
        "error_items": error_items,
        "clean_items": clean_items,
        "caught_count": caught_count,
        "overall_catch_rate_pct": overall_catch_pct,
        "exact_fix_count": exact_fix_count,
        "exact_fix_rate_pct": pct(exact_fix_count, error_items),
        "type_match_count": type_match_count,
        "type_match_rate_pct": pct(type_match_count, error_items),
        "false_positive_count": false_positive_count,
        "false_positive_rate_pct": fp_pct,
        "min_category_name": min_cat_name,
        "min_category_catch_rate_pct": min_cat_pct,
        "failed_requests": failed_requests,
        "passes_phase0_gate": passes_gate,
        "elapsed_seconds": round(elapsed, 3),
        "avg_latency_ms": round(statistics.mean(latencies_ms), 1) if latencies_ms else 0.0,
        "per_error_type": per_type_summary,
        "records": detailed_records,
    }

    print_report(summary)

    if (not args.dry_run) or args.save_dry_run:
        args.results_dir.mkdir(parents=True, exist_ok=True)
        out_path = args.results_dir / f"{sanitize_model_filename(args.model)}.json"
        out_path.write_text(
            json.dumps(summary, indent=2, ensure_ascii=False) + "\n",
            encoding="utf-8",
        )
        print(f"Saved JSON report to: {out_path}")
    else:
        planned = args.results_dir / f"{sanitize_model_filename(args.model)}.json"
        print(f"Dry run complete (pass --save-dry-run to write {planned}).")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
