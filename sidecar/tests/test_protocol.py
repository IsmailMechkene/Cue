import io
import json
import subprocess
import sys
from pathlib import Path

import pytest

from cue_sidecar.dispatcher import Dispatcher
from cue_sidecar.protocol import (
    Display,
    Element,
    NoParams,
    Rect,
    SetHotkeyParams,
    SidecarError,
    Size,
    Snapshot,
    Writer,
    parse_line,
)

SIDECAR_DIR = Path(__file__).resolve().parents[1]


def roundtrip(model):
    return type(model).model_validate(json.loads(json.dumps(model.model_dump(mode="json"))))


def test_models_roundtrip_through_json():
    rect = Rect(x=-1920, y=0, width=100, height=40)
    el = Element(id="e1", name="Export", role="Button", rect=rect, enabled=True, is_password=False)
    disp = Display(id=1, bounds=Rect(x=0, y=0, width=3840, height=2160), scale=1.5, primary=True)
    snap = Snapshot(
        app_name="Excel",
        display=disp,
        image_png="iVBORw0KGgo=",
        image_size=Size(width=1568, height=882),
        scale=1568 / 3840,
        elements=[el],
    )
    for model in (rect, el, disp, snap):
        assert roundtrip(model) == model


def test_rect_helpers():
    a = Rect(x=0, y=0, width=10, height=10)
    assert a.contains(0, 0) and a.contains(9, 9) and not a.contains(10, 5)
    assert a.intersect(Rect(x=5, y=5, width=10, height=10)) == Rect(x=5, y=5, width=5, height=5)
    assert a.intersect(Rect(x=10, y=0, width=5, height=5)) is None


def test_parse_line():
    assert parse_line(b"  \n") is None
    assert parse_line(b'{"id":1,"method":"ping"}\n') == {"id": 1, "method": "ping"}
    with pytest.raises(ValueError):
        parse_line(b"[1,2]")
    with pytest.raises(ValueError):
        parse_line(b"{nope")


def test_writer_one_line_per_message():
    buf = io.BytesIO()
    w = Writer(buf)
    w.write({"id": 1, "result": {"name": "Größe"}})
    w.emit("talk_down")
    lines = buf.getvalue().decode("utf-8").splitlines()
    assert json.loads(lines[0]) == {"id": 1, "result": {"name": "Größe"}}
    assert json.loads(lines[1]) == {"event": "talk_down", "data": {}}


def make_dispatcher():
    d = Dispatcher()
    d.add("ping", NoParams, lambda _: {"ok": True})
    d.add("set_hotkey", SetHotkeyParams, lambda p: {"key": p.key})

    def gone(_):
        raise SidecarError("not_found", "element e12 is gone")

    def boom(_):
        raise RuntimeError("kaput")

    d.add("gone", NoParams, gone)
    d.add("boom", NoParams, boom)
    return d


def test_dispatcher_replies():
    d = make_dispatcher()
    assert d.handle({"id": 1, "method": "ping"}) == {"id": 1, "result": {"ok": True}}
    assert d.handle({"id": 2, "method": "nope"})["error"]["code"] == "unknown_method"
    assert d.handle({"id": 3, "method": "gone"}) == {
        "id": 3,
        "error": {"code": "not_found", "message": "element e12 is gone"},
    }
    assert d.handle({"id": 4, "method": "boom"})["error"]["code"] == "internal"
    bad = d.handle({"id": 5, "method": "set_hotkey", "params": {"key": "Space"}})
    assert bad["error"]["code"] == "bad_params"
    assert d.handle({"id": 6, "method": "set_hotkey", "params": {"key": "F8"}})["result"] == {"key": "F8"}
    assert d.handle({"id": 7})["error"]["code"] == "bad_request"
    assert d.handle({"event": "x"}) is None


def test_process_answers_ping_and_exits_on_eof():
    proc = subprocess.run(
        [sys.executable, "-u", "-m", "cue_sidecar"],
        cwd=SIDECAR_DIR,
        input=b'{"id":1,"method":"ping","params":{}}\nnot json\n{"id":2,"method":"nope"}\n',
        capture_output=True,
        timeout=20,
    )
    assert proc.returncode == 0, proc.stderr.decode()
    msgs = [json.loads(line) for line in proc.stdout.decode("utf-8").splitlines()]
    assert msgs[0] == {"event": "ready", "data": {}}
    by_id = {m.get("id"): m for m in msgs[1:]}
    assert by_id[1]["result"]["ok"] is True
    assert by_id[None]["error"]["code"] == "bad_request"
    assert by_id[2]["error"]["code"] == "unknown_method"


def test_writer_survives_unserialisable_replies_and_dumps_nested_models():
    from cue_sidecar.protocol import result

    buf = io.BytesIO()
    w = Writer(buf)
    w.write({"id": 1, "result": object()})
    w.write(result(2, {"rect": Rect(x=1, y=2, width=3, height=4)}))
    first, second = (json.loads(line) for line in buf.getvalue().decode().splitlines())
    assert first["id"] == 1 and first["error"]["code"] == "internal"
    assert second == {"id": 2, "result": {"rect": {"x": 1, "y": 2, "width": 3, "height": 4}}}
