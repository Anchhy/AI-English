#!/usr/bin/env python3
"""
Phase 2 (Weeks 12–13): 7-Day Pilot Feedback Bundle Analyzer.

Ingests opt-in `pocket-tutor-pilot-feedback-*.json` bundles exported by pilot
testers via the mobile app's Share Sheet, summarizes device RAM tiers, 7-day
retention/activity, and ranks the Top 10 reported wrong-correction failures so
prompts, explanations, and eval sets can be updated before making the Week 14
QLoRA fine-tune decision.
"""

from __future__ import annotations

import argparse
import collections
import json
import tempfile
from pathlib import Path
from typing import Any


def analyze_bundles(bundles: list[dict[str, Any]]) -> dict[str, Any]:
    tier_counts: collections.Counter[str] = collections.Counter()
    ram_values: list[float] = []
    scenarios_completed: list[int] = []
    active_days: list[int] = []
    reports_by_type: collections.Counter[str] = collections.Counter()
    all_reports: list[dict[str, Any]] = []

    for b in bundles:
        dev = b.get("device_tier_profile", {})
        tier_counts[str(dev.get("tier", "unknown"))] += 1
        if isinstance(dev.get("ram_gb"), (int, float)):
            ram_values.append(float(dev["ram_gb"]))

        usage = b.get("pilot_usage_summary", {})
        scenarios_completed.append(int(usage.get("distinct_scenarios_completed", 0)))
        active_days.append(int(usage.get("active_days_last_7", 0)))

        for rep in b.get("wrong_correction_reports", []):
            etype = str(rep.get("error_type", "unknown"))
            reports_by_type[etype] += 1
            all_reports.append(rep)

    n = len(bundles)
    return {
        "tester_bundles": n,
        "device_tiers": dict(tier_counts),
        "avg_ram_gb": round(sum(ram_values) / len(ram_values), 2) if ram_values else 0.0,
        "avg_scenarios_completed": round(sum(scenarios_completed) / n, 2) if n else 0.0,
        "avg_active_days_last_7": round(sum(active_days) / n, 2) if n else 0.0,
        "total_wrong_correction_reports": len(all_reports),
        "top_10_reported_error_types": reports_by_type.most_common(10),
        "sample_reports": all_reports[:20],
    }


def render_markdown(summary: dict[str, Any]) -> str:
    lines = [
        "# Phase 2 Pilot Triage Report (Weeks 12–13)",
        "",
        f"- **Opt-In Tester Bundles Analyzed:** `{summary['tester_bundles']}`",
        f"- **Device Tier Split:** `{summary['device_tiers']}` (avg RAM: `{summary['avg_ram_gb']} GB`)",
        f"- **Avg Scenarios Completed / Tester:** `{summary['avg_scenarios_completed']}`",
        f"- **Avg Active Days (7-Day Pilot):** `{summary['avg_active_days_last_7']} / 7`",
        f"- **Total Wrong-Correction Reports:** `{summary['total_wrong_correction_reports']}`",
        "",
        "## Top Reported Error Categories (False Positives / Bad Fixes)",
        "",
        "| Rank | Error Type | Reported Count |",
        "| ---: | --- | ---: |",
    ]
    for idx, (etype, count) in enumerate(summary["top_10_reported_error_types"], start=1):
        lines.append(f"| {idx} | `{etype}` | {count} |")

    lines.extend(["", "## Sample Flagged Corrections for Human Audit", ""])
    for rep in summary["sample_reports"][:10]:
        lines.append(
            f"- **`{rep.get('error_type')}`**: `{rep.get('original')}` → model suggested "
            f"`{rep.get('corrected')}` *(note: {rep.get('user_note', '')})*"
        )
    return "\n".join(lines) + "\n"


def run_self_test() -> int:
    with tempfile.TemporaryDirectory() as tmp:
        sample = {
            "schema_version": "1.0",
            "device_tier_profile": {"tier": "lite", "ram_gb": 4.0},
            "pilot_usage_summary": {
                "distinct_scenarios_completed": 7,
                "active_days_last_7": 6,
            },
            "wrong_correction_reports": [
                {
                    "id": 1,
                    "error_type": "word_choice",
                    "original": "Can I pay by QR code?",
                    "corrected": "Can I pay with a QR code?",
                    "user_note": "Already natural in Cambodia",
                }
            ],
        }
        p = Path(tmp) / "pocket-tutor-pilot-feedback-test.json"
        p.write_text(json.dumps(sample), encoding="utf-8")
        summary = analyze_bundles([json.loads(p.read_text(encoding="utf-8"))])
        assert summary["tester_bundles"] == 1
        assert summary["total_wrong_correction_reports"] == 1
        assert summary["top_10_reported_error_types"][0] == ("word_choice", 1)
    print("pilot/analyze_pilot_reports.py self-test: PASS")
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="Analyze Phase 2 pilot feedback JSON bundles.")
    parser.add_argument(
        "--input-dir",
        type=Path,
        default=Path("data/raw/pilot_exports"),
        help="Folder containing exported pocket-tutor-pilot-feedback-*.json files",
    )
    parser.add_argument(
        "--output-md",
        type=Path,
        default=Path("data/raw/pilot_triage_report.md"),
        help="Output Markdown triage report path",
    )
    parser.add_argument("--self-test", action="store_true")
    args = parser.parse_args()

    if args.self_test:
        return run_self_test()

    if not args.input_dir.exists():
        print(f"No pilot export folder at {args.input_dir} yet.")
        return 0

    files = sorted(args.input_dir.glob("*.json"))
    bundles = [json.loads(f.read_text(encoding="utf-8")) for f in files]
    summary = analyze_bundles(bundles)
    md = render_markdown(summary)
    args.output_md.parent.mkdir(parents=True, exist_ok=True)
    args.output_md.write_text(md, encoding="utf-8")
    print(md)
    print(f"Wrote triage report to {args.output_md}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
