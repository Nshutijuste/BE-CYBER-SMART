# ADR: Ollama Model Selection for Be Cyber Smart

- **Status**: Accepted
- **Date**: 2026-12-04
- **Host Tested**: Windows Ollama (`http://10.10.1.83:11434`)
- **Dataset**: `backend/data/eval_20_20.json` (20 English + 20 Kinyarwanda incident messages)
- **Runner**: `backend/scripts/benchmark_ollama.py` (`backend/data/ollama_benchmark_report.json`)

## Benchmark Results

| Model | Overall Acc | EN Acc | RW Acc | Valid JSON | Avg Latency | p95 Latency |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| `qwen2.5:1.5b` | **60.0%** | **75.0%** | **45.0%** | 100.0% | **167.5 ms** | **162.6 ms** |
| `llama3.2:latest` | 50.0% | 65.0% | 35.0% | 100.0% | 359.6 ms | 426.7 ms |
| `gemma2:2b` | 50.0% | 60.0% | 40.0% | 100.0% | 410.5 ms | 340.9 ms |
| `llama3.2:1b` | 30.0% | 40.0% | 20.0% | 100.0% | 156.7 ms | 138.9 ms |

## Decision

1. **Selected model**: `qwen2.5:1.5b` (`OLLAMA_MODEL=qwen2.5:1.5b`).
   - Highest accuracy in both English (`75.0%`) and Kinyarwanda (`45.0%`), 100% JSON compliance, and fast `167.5 ms` average latency.
2. **Hybrid triage architecture**:
   - Because small 1.5B–3B models score lower zero-shot on Kinyarwanda (`45.0%`), `KeywordTriageClassifier` (`>=90%` EN/RW accuracy on `eval_20_20.json`) handles primary 5-category routing and confidence thresholding.
   - `qwen2.5:1.5b` via Ollama generates grounded, empathetic conversational guidance from the retrieved `pgvector` KB chunks and guided flow steps, with automatic fallback to deterministic copy if the Ollama host is unreachable.
