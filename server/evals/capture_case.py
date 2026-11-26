"""Records one eval case from your real screen.

Run with the SIDECAR's Python (it uses the sidecar to take the snapshot):

    sidecar\\.venv\\Scripts\\python server\\evals\\capture_case.py export-excel "How do I export this as PDF?"

You get a few seconds to hover the control that answers the question. The snapshot is taken
then, and the smallest element under the pointer becomes the expected box (a 48 px square
around the pointer if no element covers it). Writes cases/<name>.png and cases/<name>.json.
Check the PNG before committing a case: it is a picture of your screen.
"""

from __future__ import annotations

import argparse
import base64
import json
import time
from pathlib import Path

CASES = Path(__file__).parent / "cases"


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("name", help="file name for the case, e.g. export-excel")
    ap.add_argument("question")
    ap.add_argument("--delay", type=float, default=5.0, help="seconds to get the pointer in place")
    ap.add_argument("--keep-sensitive", action="store_true", help="skip redaction (don't)")
    args = ap.parse_args()

    from cue_sidecar.__main__ import set_dpi_awareness

    set_dpi_awareness()
    from pynput.mouse import Controller

    from cue_sidecar.protocol import Point, SnapshotParams
    from cue_sidecar.snapshot import Snapshotter

    for left in range(int(args.delay), 0, -1):
        print(f"hover the answer... {left}", flush=True)
        time.sleep(1)
    x, y = (int(v) for v in Controller().position)
    snap = Snapshotter().take(SnapshotParams(pointer=Point(x=x, y=y), hide_sensitive=not args.keep_sensitive))

    under = [e for e in snap.elements if e.rect.contains(x, y)]
    if under:
        best = min(under, key=lambda e: e.rect.width * e.rect.height)
        phys = best.rect
        source = f"{best.id} {best.role} {best.name!r}"
    else:
        from cue_sidecar.protocol import Rect

        phys = Rect(x=x - 24, y=y - 24, width=48, height=48)
        source = "48 px around the pointer"

    o, s = snap.display.bounds, snap.scale
    expected = {
        "x": round((phys.x - o.x) * s),
        "y": round((phys.y - o.y) * s),
        "width": max(1, round(phys.width * s)),
        "height": max(1, round(phys.height * s)),
    }

    CASES.mkdir(exist_ok=True)
    (CASES / f"{args.name}.png").write_bytes(base64.b64decode(snap.image_png))
    data = snap.model_dump(mode="json")
    data.pop("image_png")
    case = {"question": args.question, "expected_rect": expected, "snapshot": data}
    (CASES / f"{args.name}.json").write_text(json.dumps(case, indent=1, ensure_ascii=False), encoding="utf-8")
    print(f"saved {args.name}: {snap.app_name}, {len(snap.elements)} elements, expected = {source}")


if __name__ == "__main__":
    main()
