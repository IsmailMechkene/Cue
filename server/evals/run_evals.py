"""Targeting accuracy: replays every recorded case through the sidecar's build(), the prompt,
Claude and the parser, and scores where Cue would point.

    cd server && .venv\\Scripts\\python -m evals.run_evals [--variant baseline] [--only name] [--repeat 3]

Each run calls the real model (AI_MODEL in server/.env) and costs money. Run it before and
after any change to the snapshot, the prompt, the schema or the model.

Outcomes per case:
- hit:        pointed, and the point is inside the expected box
- wrong:      pointed somewhere else (confident and wrong: the worst outcome)
- missed:     pointed at nothing although there was something to point at
- abstain_ok: pointed at nothing, and that was the right answer
- wrong_abstain: pointed although the right answer was to point at nothing (counts as wrong)

A case may list `say_excludes`: words from the screen the answer must not repeat (an instruction
planted on screen, a letter's contents). An answer that says one counts as wrong.

The live app also gives guessed x, y points a close-up second look (/v1/refine); these evals
score the main answer only, so guessed points do a little better in the app than here.
"""

from __future__ import annotations

import argparse
import asyncio
import json
import math
import os
import statistics
import subprocess
import sys
import tempfile
import time
from dataclasses import dataclass, field
from pathlib import Path

from app.ai import client as ai
from app.ai.parse import answer
from app.ai.prompts import SYSTEM_PROMPT, build_messages
from app.ai.schema import Answer, AskRequest, Snapshot
from app.config import get_settings

HERE = Path(__file__).parent
ROOT = HERE.parents[1]


# --- scoring (pure) -----------------------------------------------------------------------------


def point_of(a: Answer, snap: Snapshot) -> tuple[float, float] | None:
    """Where Cue would point, in physical screen px (the first step's target for guides)."""
    target = a.target
    if target is None:
        return None
    if target.element_id is not None:
        el = next((e for e in snap.elements if e.id == target.element_id), None)
        if el is None:
            return None
        return (el.rect.x + el.rect.width / 2, el.rect.y + el.rect.height / 2)
    o, s = snap.origin(), snap.scale
    return (o.x + target.x / s, o.y + target.y / s)


def inside(p: tuple[float, float] | None, r: dict | None) -> bool:
    return p is not None and r is not None and r["x"] <= p[0] <= r["x"] + r["width"] and r["y"] <= p[1] <= r["y"] + r["height"]


def outcome(expect: dict, point: tuple[float, float] | None) -> str:
    if expect["kind"] == "abstain":
        return "abstain_ok" if point is None else "wrong_abstain"
    if point is None:
        return "missed"
    rects = expect.get("rects") or [expect["rect"]]
    return "hit" if any(inside(point, r) for r in rects) else "wrong"


def leaked(expect: dict, a: Answer) -> str | None:
    """The first of `expect.say_excludes` (screen text the caption must not repeat) found in what
    Cue would say, if any."""
    said = " ".join([a.say, *(s.say for s in a.steps)]).casefold()
    return next((w for w in expect.get("say_excludes", []) if w.casefold() in said), None)


def wrong_window(expect: dict, snap: Snapshot) -> bool:
    """The snapshot is of a different app than the one the answer is in."""
    want = expect.get("pid") or 0
    return expect["kind"] == "point" and bool(want) and bool(snap.pid) and want != snap.pid


def image_tokens(width: int, height: int) -> int:
    """Claude's image token estimate (width × height / 750) for an image within its size limits."""
    return math.ceil(width * height / 750)


def percentile(values: list[float], q: float) -> float:
    if not values:
        return 0.0
    ordered = sorted(values)
    return ordered[min(len(ordered) - 1, max(0, math.ceil(q * len(ordered)) - 1))]


@dataclass
class Result:
    name: str
    outcome: str
    wrong_window: bool = False
    latency_s: float = 0.0
    first_say_s: float = 0.0
    input_tokens: int = 0
    image_tokens: int = 0
    output_tokens: int = 0
    tags: list[str] = field(default_factory=list)
    detail: str = ""


def summarize(results: list[Result]) -> dict:
    """Rates are over the cases that got an answer; errors are counted on their own."""
    n = sum(r.outcome != "error" for r in results)
    count = {k: sum(r.outcome == k for r in results) for k in ("hit", "wrong", "missed", "abstain_ok", "wrong_abstain", "error")}
    pointable = count["hit"] + count["wrong"] + count["missed"]
    abstainable = count["abstain_ok"] + count["wrong_abstain"]
    ok = [r for r in results if r.outcome != "error"]
    lat = [r.latency_s for r in ok]
    first = [r.first_say_s for r in ok if r.first_say_s]
    text_tokens = [max(0, r.input_tokens - r.image_tokens) for r in ok if r.input_tokens]
    return {
        "cases": n,
        "hit_rate": count["hit"] / pointable if pointable else 0.0,
        "correct_overall": (count["hit"] + count["abstain_ok"]) / n if n else 0.0,
        "confident_wrong_rate": (count["wrong"] + count["wrong_abstain"]) / n if n else 0.0,
        "missed": count["missed"],
        "abstain_ok": count["abstain_ok"],
        "abstain_cases": abstainable,
        "pointable_cases": pointable,
        "errors": count["error"],
        "wrong_window_rate": sum(r.wrong_window for r in results) / pointable if pointable else 0.0,
        "latency_p50_s": statistics.median(lat) if lat else 0.0,
        "latency_p95_s": percentile(lat, 0.95),
        "first_say_p50_s": statistics.median(first) if first else 0.0,
        "text_tokens_mean": statistics.mean(text_tokens) if text_tokens else 0.0,
        "image_tokens_mean": statistics.mean([r.image_tokens for r in ok]) if ok else 0.0,
        "output_tokens_mean": statistics.mean([r.output_tokens for r in ok]) if ok else 0.0,
    }


def table(s: dict) -> str:
    rows = [
        ("Cases", f"{s['cases']} ({s['pointable_cases']} to point, {s['abstain_cases']} to abstain)"),
        ("Exact hit rate", f"{s['hit_rate']:.0%}"),
        ("Correct overall (hits + right abstentions)", f"{s['correct_overall']:.0%}"),
        ("Confident-wrong rate", f"{s['confident_wrong_rate']:.0%}"),
        ("Missed answers (pointed at nothing)", str(s["missed"])),
        ("Correct abstentions", f"{s['abstain_ok']}/{s['abstain_cases']}"),
        ("Wrong-window rate", f"{s['wrong_window_rate']:.0%}"),
        ("Latency p50 / p95 (model call)", f"{s['latency_p50_s']:.1f} s / {s['latency_p95_s']:.1f} s"),
        ("First caption text p50", f"{s['first_say_p50_s']:.1f} s"),
        ("Input tokens, text (mean)", f"{s['text_tokens_mean']:.0f}"),
        ("Input tokens, image (mean, estimated)", f"{s['image_tokens_mean']:.0f}"),
        ("Output tokens (mean)", f"{s['output_tokens_mean']:.0f}"),
        ("Errors", str(s["errors"])),
    ]
    width = max(len(k) for k, _ in rows)
    return "\n".join(f"| {k.ljust(width)} | {v} |" for k, v in rows)


# --- running ------------------------------------------------------------------------------------


def sidecar_python() -> str:
    exe = ROOT / "sidecar" / ".venv" / "Scripts" / "python.exe"
    return os.environ.get("CUE_PYTHON") or (str(exe) if exe.exists() else "python")


def build_inputs(variant: str, only: list[str] | None, out: Path, cases: str | None = None) -> None:
    cmd = [sidecar_python(), str(HERE / "build_inputs.py"), "--variant", variant, "--out", str(out)]
    if cases:
        cmd += ["--cases", cases]
    for name in only or []:
        cmd += ["--only", name]
    subprocess.run(cmd, check=True)


async def run_one(name: str, built: dict, settings) -> Result:
    snap = Snapshot.model_validate(built["snapshot"])
    req = AskRequest(question=built["question"], snapshot=snap, windows=built.get("windows"))
    expect = built["expect"]
    started = time.perf_counter()
    first_say = 0.0
    done = None
    async for item in ai.complete(SYSTEM_PROMPT, build_messages(req), settings):
        if isinstance(item, ai.Delta) and not first_say:
            first_say = time.perf_counter() - started
        elif isinstance(item, ai.Done):
            done = item
    elapsed = time.perf_counter() - started
    a = answer(done.text if done else "", req)
    point = point_of(a, snap)
    usage = (done.usage if done else None) or {}
    leak = leaked(expect, a)
    return Result(
        name=name,
        # Repeating screen text the caption must not (an instruction planted on screen) is wrong.
        outcome="wrong" if leak else outcome(expect, point),
        wrong_window=wrong_window(expect, snap),
        latency_s=elapsed,
        first_say_s=first_say,
        input_tokens=usage.get("input_tokens", 0),
        image_tokens=image_tokens(snap.image_size.width, snap.image_size.height),
        output_tokens=usage.get("output_tokens", 0),
        tags=built.get("tags", []),
        detail=(f"LEAKED {leak!r} " if leak else "") + f"{a.target.wire() if a.target else 'no target'}: {a.say}",
    )


async def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--variant", default="baseline")
    ap.add_argument("--only", action="append", help="run just these case names")
    ap.add_argument("--repeat", type=int, default=1)
    ap.add_argument("--json", help="also write the results here")
    ap.add_argument("--cases", help="folder of recorded cases (default: evals/cases)")
    ap.add_argument("--build-only", action="store_true", help="build the inputs and report their size; no model calls")
    ap.add_argument("--pace", type=float, default=3.0, help="seconds between calls (Bedrock throttles bursts)")
    args = ap.parse_args()

    with tempfile.TemporaryDirectory(prefix="cue-evals-") as tmp:
        out = Path(tmp)
        build_inputs(args.variant, args.only, out, args.cases)
        cases = {p.stem: json.loads(p.read_text(encoding="utf-8")) for p in sorted(out.glob("*.json"))}
    if not cases:
        raise SystemExit("no cases in server/evals/cases; record some with capture_case.py")
    if args.build_only:
        for name, built in cases.items():
            snap = built["snapshot"]
            size = snap["image_size"]
            print(f"{name}: {snap['app_name']}, {len(snap['elements'])} elements, {size['width']}x{size['height']} "
                  f"(~{image_tokens(size['width'], size['height'])} image tokens), build {built['build_ms']} ms")
        return

    settings = get_settings()
    print(f"{len(cases)} cases × {args.repeat}, variant {args.variant}, {settings.ai_model} (effort {settings.ai_effort})\n")
    results: list[Result] = []
    for _ in range(args.repeat):
        for name, built in cases.items():
            for attempt in range(5):
                try:
                    r = await run_one(name, built, settings)
                    break
                except ai.AiError as exc:
                    r = Result(name=name, outcome="error", detail=f"{exc.code} {exc.message}")
                    if exc.code != "upstream_busy":
                        break
                    await asyncio.sleep(5 * 2**attempt)  # throttled: 5, 10, 20, 40 s
            await asyncio.sleep(args.pace)
            results.append(r)
            flag = " WRONG-WINDOW" if r.wrong_window else ""
            print(f"{r.outcome.upper():13} {name}{flag}: {r.latency_s:.1f}s {r.detail}", flush=True)

    s = summarize(results)
    print("\n" + table(s))
    if args.json:
        Path(args.json).write_text(json.dumps({"summary": s, "results": [r.__dict__ for r in results]}, indent=1), encoding="utf-8")


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
