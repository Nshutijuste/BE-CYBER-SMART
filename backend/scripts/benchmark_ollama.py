"""Benchmark candidate Ollama models on the 20 EN + 20 RW triage dataset.

Usage from backend/ with (.venv) active:
    PYTHONPATH=. python scripts/benchmark_ollama.py --check
    PYTHONPATH=. python scripts/benchmark_ollama.py --models llama3.2:1b,qwen2.5:1.5b
"""

import argparse
import json
import statistics
import time
import urllib.error
import urllib.request
from dataclasses import dataclass
from pathlib import Path
from typing import Any

CATEGORIES = (
    "mobile_money_scam",
    "account_hijack",
    "phishing_link",
    "extortion_or_impersonation",
    "safe_or_general",
)

DEFAULT_DATASET = Path(__file__).resolve().parents[1] / "data" / "eval_20_20.json"

SYSTEM_PROMPT = (
    "You are a cybersecurity triage classifier for Be Cyber Smart. "
    "Classify the user's message into exactly one category from: "
    f"{', '.join(CATEGORIES)}. "
    'Respond ONLY with valid JSON: {"category": "<one_category>", "confidence": 0.0}.'
)


@dataclass(frozen=True)
class EvalCase:
    id: str
    language: str
    expected_category: str
    message: str


def load_dataset(path: Path) -> list[EvalCase]:
    raw = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(raw, list):
        raise TypeError("Dataset must be a JSON list.")
    cases: list[EvalCase] = []
    for entry in raw:
        cat = entry["expected_category"]
        if cat not in CATEGORIES:
            raise ValueError(f"Unknown category {cat!r} in {entry.get('id')}")
        cases.append(
            EvalCase(
                id=str(entry["id"]),
                language=str(entry["language"]),
                expected_category=cat,
                message=str(entry["message"]),
            )
        )
    return cases


def extract_category(raw_text: str) -> str | None:
    text = raw_text.strip()
    if text.startswith("```"):
        lines = [line for line in text.splitlines() if not line.strip().startswith("```")]
        text = "\n".join(lines).strip()
    try:
        parsed = json.loads(text)
        cat = parsed.get("category")
        if isinstance(cat, str) and cat in CATEGORIES:
            return cat
    except json.JSONDecodeError:
        pass
    lowered = text.lower()
    for cat in CATEGORIES:
        if cat in lowered:
            return cat
    return None


def query_ollama(base_url: str, model: str, message: str, timeout: float = 180.0) -> tuple[str, float]:
    url = f"{base_url.rstrip('/')}/api/chat"
    payload = {
        "model": model,
        "stream": False,
        "format": "json",
        "options": {"temperature": 0},
        "messages": [
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user", "content": message},
        ],
    }
    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    start = time.perf_counter()
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        body = json.loads(resp.read().decode("utf-8"))
    elapsed_ms = (time.perf_counter() - start) * 1000.0
    content = body.get("message", {}).get("content", "")
    return content, elapsed_ms


def evaluate_model(base_url: str, model: str, cases: list[EvalCase]) -> dict[str, Any]:
    latencies: list[float] = []
    correct_by_lang = {"en": 0, "rw": 0}
    total_by_lang = {"en": 0, "rw": 0}
    valid_json = 0

    for case in cases:
        raw, ms = query_ollama(base_url, model, case.message)
        latencies.append(ms)
        total_by_lang[case.language] = total_by_lang.get(case.language, 0) + 1
        try:
            parsed = json.loads(raw)
            if isinstance(parsed, dict) and parsed.get("category") in CATEGORIES:
                valid_json += 1
        except json.JSONDecodeError:
            pass
        predicted = extract_category(raw)
        if predicted == case.expected_category:
            correct_by_lang[case.language] = correct_by_lang.get(case.language, 0) + 1

    total = len(cases)
    total_correct = sum(correct_by_lang.values())
    sorted_lat = sorted(latencies)
    p95_idx = min(len(sorted_lat) - 1, int(len(sorted_lat) * 0.95))
    return {
        "model": model,
        "total": total,
        "accuracy": round(total_correct / total, 4) if total else 0.0,
        "en_accuracy": round(correct_by_lang["en"] / total_by_lang["en"], 4) if total_by_lang["en"] else 0.0,
        "rw_accuracy": round(correct_by_lang["rw"] / total_by_lang["rw"], 4) if total_by_lang["rw"] else 0.0,
        "json_rate": round(valid_json / total, 4) if total else 0.0,
        "avg_ms": round(statistics.mean(latencies), 1) if latencies else 0.0,
        "p95_ms": round(sorted_lat[p95_idx], 1) if sorted_lat else 0.0,
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Benchmark candidate Ollama models on 20+20 messages.")
    parser.add_argument("--dataset", type=Path, default=DEFAULT_DATASET)
    parser.add_argument("--ollama-url", default="http://127.0.0.1:11434")
    parser.add_argument("--models", default="llama3.2:1b,qwen2.5:1.5b,gemma2:2b")
    parser.add_argument("--check", action="store_true", help="Only validate dataset without calling Ollama.")
    parser.add_argument("--out", type=Path, default=None, help="Optional JSON output report path.")
    args = parser.parse_args(argv)

    cases = load_dataset(args.dataset)
    en_count = sum(1 for c in cases if c.language == "en")
    rw_count = sum(1 for c in cases if c.language == "rw")
    print(f"Dataset OK: {len(cases)} messages ({en_count} EN + {rw_count} RW).")
    if args.check:
        return 0

    models = [m.strip() for m in args.models.split(",") if m.strip()]
    results = []
    for model in models:
        try:
            res = evaluate_model(args.ollama_url, model, cases)
        except urllib.error.URLError as exc:
            print(f"Could not reach Ollama at {args.ollama_url}: {exc}")
            return 1
        results.append(res)
        print(
            f"{res['model']:20s} | acc={res['accuracy']:.1%} "
            f"(EN={res['en_accuracy']:.1%}, RW={res['rw_accuracy']:.1%}) | "
            f"json={res['json_rate']:.1%} | avg={res['avg_ms']}ms | p95={res['p95_ms']}ms"
        )

    if args.out:
        args.out.write_text(json.dumps(results, indent=2), encoding="utf-8")
        print(f"Saved report to {args.out}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
