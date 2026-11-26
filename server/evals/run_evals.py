"""Targeting accuracy: runs every case in cases/ through prompts + Claude + parse.

    cd server && .venv\\Scripts\\python -m evals.run_evals [--only name] [--repeat 3]

A case is a hit when the answer's point (the target element's centre, or x, y) falls inside
expected_rect. Prints per-case results, the hit rate and p50 / p95 latency. Every run calls the
real model and costs money (roughly a cent or two per case). Run it before changing the
prompt, the schema or the model.
"""

from __future__ import annotations

import argparse
import asyncio
import base64
import json
import statistics
import time
from pathlib import Path

from app.ai import client as ai
from app.ai.parse import answer
from app.ai.prompts import SYSTEM_PROMPT, build_messages
from app.ai.schema import Answer, AskRequest, Snapshot
from app.config import get_settings

CASES = Path(__file__).parent / "cases"


def load(name: str) -> tuple[AskRequest, dict]:
    case = json.loads((CASES / f"{name}.json").read_text(encoding="utf-8"))
    snap = dict(case["snapshot"])
    snap["image_png"] = base64.b64encode((CASES / f"{name}.png").read_bytes()).decode("ascii")
    return AskRequest(question=case["question"], snapshot=Snapshot.model_validate(snap)), case["expected_rect"]


def point_of(a: Answer, snap: Snapshot) -> tuple[float, float] | None:
    """The answer's target as a point in image px (the first step's target for guides)."""
    target = a.target
    if target is None:
        return None
    if target.element_id is not None:
        el = next(e for e in snap.elements if e.id == target.element_id)
        o, s = snap.display.bounds, snap.scale
        return ((el.rect.x - o.x + el.rect.width / 2) * s, (el.rect.y - o.y + el.rect.height / 2) * s)
    return (target.x, target.y)


def inside(p: tuple[float, float] | None, r: dict) -> bool:
    return p is not None and r["x"] <= p[0] <= r["x"] + r["width"] and r["y"] <= p[1] <= r["y"] + r["height"]


async def run_one(name: str, settings) -> tuple[bool, float, str]:
    req, expected = load(name)
    started = time.perf_counter()
    first_say = None
    text = ""
    async for item in ai.complete(SYSTEM_PROMPT, build_messages(req), settings):
        if isinstance(item, ai.Delta) and first_say is None:
            first_say = time.perf_counter() - started
        elif isinstance(item, ai.Done):
            text = item.text
    elapsed = time.perf_counter() - started
    a = answer(text, req)
    hit = inside(point_of(a, req.snapshot), expected)
    how = f"{a.target.wire() if a.target else 'no target'}"
    return hit, elapsed, f"{'HIT ' if hit else 'MISS'} {name}: {elapsed:.1f}s (first text {first_say or 0:.1f}s) {how} — {a.say}"


async def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--only", action="append", help="run just these case names")
    ap.add_argument("--repeat", type=int, default=1)
    args = ap.parse_args()

    names = args.only or sorted(p.stem for p in CASES.glob("*.json"))
    if not names:
        raise SystemExit(f"no cases in {CASES}; record some with capture_case.py")
    settings = get_settings()
    print(f"{len(names)} cases × {args.repeat} on {settings.ai_model} (effort {settings.ai_effort})")

    hits, times = 0, []
    for _ in range(args.repeat):
        for name in names:
            try:
                hit, elapsed, line = await run_one(name, settings)
            except ai.AiError as exc:
                hit, elapsed, line = False, 0.0, f"ERR  {name}: {exc.code} {exc.message}"
            hits += hit
            if elapsed:
                times.append(elapsed)
            print(line, flush=True)

    total = len(names) * args.repeat
    print(f"\nhit rate {hits}/{total} = {hits / total:.0%}")
    if times:
        times.sort()
        p95 = times[min(len(times) - 1, int(len(times) * 0.95))]
        print(f"latency p50 {statistics.median(times):.1f}s, p95 {p95:.1f}s")


if __name__ == "__main__":
    asyncio.run(main())
