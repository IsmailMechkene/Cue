"""Records one eval case from your real screen.

Run with the SIDECAR's Python (it reads the screen the way Cue does):

    sidecar\\.venv\\Scripts\\python server\\evals\\capture_case.py vscode-spaces "How do I switch this file from tabs to spaces?"

Two phases, a few seconds each:
1. Put the pointer where it would be when you ask (anywhere over the app, not on the answer).
   The snapshot is taken then, exactly as Cue takes it at talk-key down.
2. Hover the control that answers the question (for a multi-step task: the first click).
   The smallest clickable element under the pointer becomes the expected box; without one,
   a 48 px square (or --box). The window under it is the expected app.
With --abstain there is no phase 2: the right answer is to point at nothing.

Without the mouse (record_suite.py does this): --at X,Y sets the pointer, and --expect picks
the expected element by name (a regular expression, with --role and --near to choose).

Writes cases/<name>/case.json and cases/<name>/screen.png (full resolution, sensitive fields
blurred). Look at the PNG before sharing a case: it is a picture of your screen.
"""

from __future__ import annotations

import argparse
import csv
import io
import json
import math
import re
import subprocess
import sys
import time
from pathlib import Path

CASES = Path(__file__).parent / "cases"
CUE_EXES = {"electron.exe", "cue.exe"}
CLICKABLE = {
    "Button", "CheckBox", "ComboBox", "Edit", "Hyperlink", "ListItem", "MenuItem", "RadioButton",
    "SplitButton", "TabItem", "TreeItem", "DataItem", "HeaderItem", "Slider", "Spinner", "Text",
}

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "sidecar"))


def cue_pids() -> list[int]:
    """Cue's processes, excluded like the app does (pipeline.cjs cuePids)."""
    out = subprocess.run(["tasklist", "/FO", "CSV", "/NH"], capture_output=True, text=True, check=False).stdout
    return [int(row[1]) for row in csv.reader(io.StringIO(out)) if len(row) > 1 and row[0].lower() in CUE_EXES]


def cursor() -> tuple[int, int]:
    import ctypes
    from ctypes import wintypes

    pt = wintypes.POINT()
    ctypes.windll.user32.GetCursorPos(ctypes.byref(pt))
    return pt.x, pt.y


def countdown(what: str, seconds: float) -> tuple[int, int]:
    for left in range(int(seconds), 0, -1):
        print(f"{what}... {left}", flush=True)
        time.sleep(1)
    return cursor()


def expected_box(raw, x: int, y: int, box: tuple[int, int] | None):
    """The element the user hovered: smallest clickable one under the point, else the smallest
    named one, else a square around the point. Returns (rect dict, description)."""
    if box is None:
        under = [e for e in raw if e.rect.contains(x, y) and e.rect.width >= 2 and e.rect.height >= 2]
        for pool in ([e for e in under if e.role in CLICKABLE], [e for e in under if e.name]):
            if pool:
                best = min(pool, key=lambda e: e.rect.width * e.rect.height)
                return best.rect.model_dump(), f"{best.role} {best.name!r}"
        box = (48, 48)
    w, h = box
    return {"x": x - w // 2, "y": y - h // 2, "width": w, "height": h}, f"{w}x{h} px around the pointer"


def find_expected(raw, pattern: str, role: str | None = None, near: tuple[int, int] | None = None) -> list[tuple[dict, str]]:
    """Elements named like `pattern` (whole name, any case), optionally of `role`, as (rect, description).
    All of them when several are equally right (the same button in two toolbars); with `near`,
    only the closest one (the close button of the active tab). Raises when nothing matches."""
    rx = re.compile(pattern, re.IGNORECASE)
    found = [e for e in raw if rx.fullmatch(e.name or "") and (role is None or e.role == role) and e.rect.width >= 2]
    if not found:
        raise LookupError(f"no element matches {pattern!r} (role {role})")
    if near is not None:
        found = [min(found, key=lambda e: math.hypot(e.rect.x + e.rect.width / 2 - near[0], e.rect.y + e.rect.height / 2 - near[1]))]
    return [(e.rect.model_dump(), f"{e.role} {e.name!r}") for e in found]


EMAIL = re.compile(r"[\w.+-]+@[\w-]+\.[\w.-]+")


def private_strings() -> list[str]:
    """Extra strings to keep out of saved cases (your name, say), from CUE_EVAL_PRIVATE, ;-separated."""
    import os

    return [s.strip() for s in os.environ.get("CUE_EVAL_PRIVATE", "").split(";") if s.strip()]


def hide_private(cap, extra: list[str]):
    """Blurs and scrubs elements that show an email address or one of `extra` (eval files only)."""
    from cue_sidecar import redact
    from cue_sidecar.uia import RawElement

    lowered = [s.lower() for s in extra]
    hit = lambda n: bool(n) and (EMAIL.search(n) or any(s in n.lower() for s in lowered))  # noqa: E731
    rects = [e.rect for e in cap.raw if hit(e.name)]
    # A picture right beside your name is your photo (the Settings account header).
    rects += [
        e.rect for e in cap.raw
        if e.role == "Image" and any(abs(e.rect.x + e.rect.width - r.x) < 60 and e.rect.y < r.y + r.height and r.y < e.rect.y + e.rect.height for r in rects)
    ]
    if rects:
        cap.image = redact.apply(cap.image, rects, cap.display.bounds, 1.0)
        cap.raw = [RawElement(e.index, "[private]", e.role, e.rect, e.enabled, e.is_password) if hit(e.name) else e for e in cap.raw]
    return len(rects)


def record(
    name: str,
    question: str,
    *,
    at: tuple[int, int],
    abstain: bool = False,
    expect: str | list[tuple[str, str | None]] | None = None,
    role: str | None = None,
    near: tuple[int, int] | None = None,
    expect_rect: dict | None = None,
    tags: list[str] | None = None,
    note: str = "",
    whole_screen: bool = False,
    cases_dir: Path = CASES,
    overwrite: bool = False,
    hover: tuple[int, int] | None = None,
    box: tuple[int, int] | None = None,
) -> dict:
    """Takes the snapshot with the pointer at `at`, works out the expected answer and saves the case."""
    from cue_sidecar.__main__ import set_dpi_awareness

    set_dpi_awareness()
    from cue_sidecar import cases, foreground
    from cue_sidecar.protocol import Point, SnapshotParams
    from cue_sidecar.snapshot import Snapshotter

    folder = Path(cases_dir) / name
    if folder.exists() and not overwrite:
        raise FileExistsError(f"{folder} exists; pass --overwrite to replace it")
    exclude = cue_pids()
    cap = Snapshotter().gather(SnapshotParams(pointer=Point(x=at[0], y=at[1]), exclude_pids=exclude, only_app=not whole_screen))
    print(f"[{name}] snapshot: {cap.window.app_name if cap.window else 'Desktop'}, {len(cap.raw)} raw elements")

    out: dict = {"kind": "abstain", "rect": None, "pid": cap.window.pid if cap.window else 0}
    if not abstain:
        rects: list[dict] = []
        if expect_rect is not None:
            rects = expect_rect if isinstance(expect_rect, list) else [expect_rect]
            source = "given rect"
        elif expect is not None:
            # One pattern, or several equally right answers ("New folder" on the ribbon or the
            # Quick Access toolbar): a point inside any of them is a hit.
            options = [(expect, role)] if isinstance(expect, str) else expect
            found = [hit for pat, r in options for hit in find_expected(cap.raw, pat, r, near)]
            rects, source = [f[0] for f in found], " | ".join(f[1] for f in found)
        else:
            hx, hy = hover if hover is not None else countdown("now hover the answer", 5)
            rect, source = expected_box(cap.raw, hx, hy, box)
            rects = [rect]
        rect = rects[0]
        cx, cy = rect["x"] + rect["width"] // 2, rect["y"] + rect["height"] // 2
        target_window = foreground.window_at(cx, cy, exclude)
        out = {
            "kind": "point",
            "rect": rect,
            "rects": rects,
            "source": source,
            "pid": target_window.pid if target_window else 0,
            "app_name": target_window.app_name if target_window else "",
        }
        print(f"[{name}] expected: {source} at {rects}")
        if cap.window and target_window and target_window.pid != cap.window.pid:
            print(f"[{name}] note: the snapshot is of {cap.window.app_name}, the answer is in {target_window.app_name} (wrong window)")

    hidden = hide_private(cap, private_strings())
    if hidden:
        print(f"[{name}] hid {hidden} private field(s) from the saved case")
    png, data = cases.dump(cap)
    folder.mkdir(parents=True, exist_ok=True)
    (folder / "screen.png").write_bytes(png)
    import platform

    # "10.0.22631" → the server's Settings reference picks Windows 10 or 11 from the build.
    case = {"question": question, "expect": out, "tags": tags or [], "note": note, "windows": platform.version(), "capture": data}
    (folder / "case.json").write_text(json.dumps(case, indent=1, ensure_ascii=False), encoding="utf-8")
    return case


def _pair(text: str | None) -> tuple[int, int] | None:
    if not text:
        return None
    a, b = (int(v) for v in re.split(r"[,x]", text.lower()))
    return a, b


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("name", help="folder name for the case, e.g. vscode-spaces")
    ap.add_argument("question")
    ap.add_argument("--abstain", action="store_true", help="the right answer is to point at nothing")
    ap.add_argument("--box", help="expected box WxH around the hovered point, when no element fits (e.g. 24x24)")
    ap.add_argument("--at", help="pointer X,Y (physical px) instead of phase 1")
    ap.add_argument("--expect", help="expected element's name, a regular expression, instead of phase 2")
    ap.add_argument("--role", help="with --expect: the element's role (Button, MenuItem, ...)")
    ap.add_argument("--near", help="with --expect: pick the match nearest X,Y")
    ap.add_argument("--tag", action="append", default=[], help="e.g. tiny-icon, duplicate-label, covered")
    ap.add_argument("--note", default="")
    ap.add_argument("--delay", type=float, default=5.0, help="seconds for each phase")
    ap.add_argument("--whole-screen", action="store_true", help="don't grey out other apps (Share only the app off)")
    ap.add_argument("--overwrite", action="store_true")
    ap.add_argument("--cases", default=str(CASES), help="folder to save the case in")
    args = ap.parse_args()

    at = _pair(args.at) or countdown("pointer where you'd ask from", args.delay)
    record(
        args.name,
        args.question,
        at=at,
        abstain=args.abstain,
        expect=args.expect,
        role=args.role,
        near=_pair(args.near),
        tags=args.tag,
        note=args.note,
        whole_screen=args.whole_screen,
        cases_dir=Path(args.cases),
        overwrite=args.overwrite,
        box=_pair(args.box),
    )
    print("saved")


if __name__ == "__main__":
    main()
