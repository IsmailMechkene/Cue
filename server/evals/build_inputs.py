"""Turns recorded cases into model inputs with the sidecar's current snapshot.build().

Runs with the SIDECAR's Python (run_evals.py starts it for you):

    sidecar\\.venv\\Scripts\\python server\\evals\\build_inputs.py --variant baseline --out <dir>

Offline: no screen, no UI Automation, no network. Writes <out>/<case>.json, each with the
question, the expected answer and the snapshot exactly as Cue would send it.
"""

from __future__ import annotations

import argparse
import json
import sys
import time
from pathlib import Path

CASES = Path(__file__).parent / "cases"

# One entry per variant measured in docs/06-tests/evaluation.md. Each maps to build() keyword
# arguments; "baseline" is Cue as it ships.
VARIANTS: dict[str, dict] = {
    "baseline": {},
    "crop": {"crop_to_app": True},
    "pointer": {"crop_to_app": True, "with_pointer": True},
    "parents": {"crop_to_app": True, "context": True, "with_parents": True},
    "all": {"crop_to_app": True, "with_pointer": True, "context": True, "with_parents": True},
    # Before Windows OCR joined the element list.
    "no-ocr": {"crop_to_app": True, "with_pointer": True, "context": True},
    # What the app sends today. OCR runs on the case's screenshot at replay, as in the app.
    "shipped": {"crop_to_app": True, "with_pointer": True, "context": True, "with_ocr": True},
}


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--variant", default="baseline", choices=sorted(VARIANTS))
    ap.add_argument("--out", required=True)
    ap.add_argument("--only", action="append")
    ap.add_argument("--cases", default=str(CASES), help="folder of recorded cases")
    args = ap.parse_args()
    root = Path(args.cases)

    sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "sidecar"))
    from cue_sidecar import cases, ocr
    from cue_sidecar.snapshot import app_region, build, read_text

    reader = ocr.Reader() if VARIANTS[args.variant].get("with_ocr") else None
    if reader is not None and not reader.available:
        sys.exit("this variant needs Windows OCR, and this PC has no OCR language")

    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    names = args.only or sorted(p.name for p in root.iterdir() if (p / "case.json").exists())
    for name in names:
        folder = root / name
        case = json.loads((folder / "case.json").read_text(encoding="utf-8"))
        cap = cases.load(case["capture"], (folder / "screen.png").read_bytes())
        t0 = time.perf_counter()
        if reader is not None and cap.window is not None:
            cap.ocr = read_text(reader, cap.image, cap.display.bounds, app_region(cap))
        snap, _ids = build(cap, hide_sensitive=True, **VARIANTS[args.variant])
        built = {
            "question": case["question"],
            "expect": case["expect"],
            "tags": case.get("tags", []),
            # Cases from before this field were all recorded on Windows 10.
            "windows": case.get("windows", "10"),
            "build_ms": round((time.perf_counter() - t0) * 1000, 1),
            "capture_ms": case["capture"].get("timings_ms", {}),
            "snapshot": snap.model_dump(mode="json"),
        }
        (out / f"{name}.json").write_text(json.dumps(built, ensure_ascii=False), encoding="utf-8")
    print(f"built {len(names)} cases ({args.variant})")


if __name__ == "__main__":
    main()
