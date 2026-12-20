# Pull and benchmark all 5 Phase 0 candidate on-device models sequentially
$ErrorActionPreference = "Stop"

$models = @(
    "qwen3:1.7b",
    "llama3.2:3b",
    "phi4-mini",
    "gemma3:4b",
    "qwen3:4b"
)

foreach ($m in $models) {
    Write-Host "`n>>> Pulling $m ..." -ForegroundColor Cyan
    ollama pull $m
    Write-Host ">>> Benchmarking $m on eval/eval.jsonl ..." -ForegroundColor Green
    python benchmark/run_benchmark.py $m --workers 2
}

python benchmark/compare_models.py --write-report
