import base64
import io
import json

import pytest
from PIL import Image

from cue_sidecar import cases
from cue_sidecar.foreground import Window
from cue_sidecar.protocol import Display, Point, Rect
from cue_sidecar.snapshot import Capture, build
from cue_sidecar.uia import RawElement

DISPLAY = Display(id=1, bounds=Rect(x=-1920, y=0, width=1920, height=1080), scale=1.0)


def raw(i, name, role, x, y, w=80, h=24, password=False):
    return RawElement(index=i, name=name, role=role, rect=Rect(x=x, y=y, width=w, height=h), enabled=True, is_password=password)


def capture(elements, image=None):
    img = image or Image.new("RGB", (1920, 1080), (200, 200, 200))
    window = Window(hwnd=1, pid=42, exe=r"C:\Users\someone\AppData\Local\App\app.exe", title="Secret plan.docx - App",
                    class_name="AppWindow", rect=Rect(x=-1920, y=0, width=1920, height=1040), app_name="App")
    return Capture(display=DISPLAY, pointer=Point(x=-1000, y=500), window=window, image=img, raw=elements,
                   app_rects=[window.rect], timings_ms={"uia": 12.0, "gather": 40.0})


def decode(snap):
    return Image.open(io.BytesIO(base64.b64decode(snap.image_png))).convert("RGB")


def test_build_ids_scale_and_app():
    snap, ids = build(capture([raw(0, "Save", "Button", -1900, 10), raw(1, "", "Pane", -1920, 0, 1920, 1080)]))
    assert [e.id for e in snap.elements] == ["e1"] and ids == {"e1": 0}  # the unnamed pane is layout
    assert snap.app_name == "App" and snap.pid == 42
    assert snap.image_size.width == 1568 and snap.scale == pytest.approx(1568 / 1920)
    assert snap.display.bounds.x == -1920  # negative origin kept for mapping back
    assert snap.region is None  # the whole display


def test_build_crops_to_the_app_and_keeps_its_detail():
    cap = capture([raw(0, "Save", "Button", -1500, 210), raw(1, "Elsewhere", "Button", -300, 900)])
    cap.app_rects = [Rect(x=-1600, y=200, width=1000, height=600), Rect(x=-700, y=300, width=200, height=200)]  # window, menu
    snap, _ids = build(cap, crop_to_app=True)
    # The union of the app's windows plus the margin, at full resolution (it fits in 1568 px).
    assert snap.region == Rect(x=-1612, y=188, width=1124, height=624)
    assert (snap.image_size.width, snap.image_size.height) == (1124, 624) and snap.scale == 1.0
    assert [e.name for e in snap.elements] == ["Save"]  # controls outside the crop are left out
    assert decode(snap).size == (1124, 624)


def test_build_without_app_windows_sends_the_whole_display():
    cap = capture([])
    cap.app_rects = []
    snap, _ids = build(cap, crop_to_app=True)
    assert snap.region is None and snap.image_size.width == 1568


def test_build_blurs_and_scrubs_password_fields():
    img = Image.new("RGB", (1920, 1080), (255, 255, 255))
    # A sharp checkerboard where the password field is, so blurring is visible.
    for x in range(400, 600):
        for y in range(300, 340):
            img.putpixel((x, y), (0, 0, 0) if (x // 2 + y // 2) % 2 else (255, 255, 255))
    pw = raw(0, "hunter2", "Edit", -1920 + 400, 300, 200, 40, password=True)
    snap, _ = build(capture([pw], img))
    assert snap.elements[0].name == ""  # the value never leaves
    region = decode(snap).crop((int(420 * snap.scale), int(305 * snap.scale), int(580 * snap.scale), int(335 * snap.scale)))
    lo, hi = region.convert("L").getextrema()
    assert hi - lo < 60  # no checkerboard left

    kept, _ = build(capture([pw], img), hide_sensitive=False)
    assert kept.elements[0].name == "hunter2"


def test_build_blurs_sensitive_fields_that_were_ranked_out():
    # 301 buttons fill the list; the password field is ranked out of it but still blurred.
    buttons = [raw(i, f"b{i}", "Button", -1900 + (i % 20) * 90, 600 + (i // 20) * 25, 80, 20) for i in range(301)]
    pw = raw(999, "", "Edit", -1920 + 1700, 50, 200, 40, password=True)
    img = Image.new("RGB", (1920, 1080), (255, 255, 255))
    for x in range(1700, 1900):
        for y in range(50, 90):
            img.putpixel((x, y), (0, 0, 0) if (x // 2 + y // 2) % 2 else (255, 255, 255))
    cap = capture([*buttons, pw], img)
    cap.pointer = Point(x=-1900, y=600)
    snap, _ = build(cap)
    assert all(e.is_password is False for e in snap.elements)  # not in the list
    s = snap.scale
    lo, hi = decode(snap).crop((int(1720 * s), int(55 * s), int(1880 * s), int(85 * s))).convert("L").getextrema()
    assert hi - lo < 60


def test_case_round_trip_is_redacted_and_private():
    pw = raw(0, "Password: hunter2", "Edit", -1500, 300, 200, 40, password=True)
    ok = raw(1, "Save", "Button", -1900, 10)
    png, data = cases.dump(capture([pw, ok]))
    text = json.dumps(data)
    assert "hunter2" not in text
    assert "someone" not in text and "Secret plan" not in text  # no user folder, no document title
    assert data["window"]["exe"] == "app.exe"

    back = cases.load(json.loads(text), png)
    assert back.display == DISPLAY and back.pointer == Point(x=-1000, y=500)
    assert [e.name for e in back.raw] == ["", "Save"]
    assert back.image.size == (1920, 1080)
    a, _ = build(back)
    b, _ = build(capture([pw, ok]))
    assert [e.model_dump() for e in a.elements] == [e.model_dump() for e in b.elements]


def test_old_case_format_is_refused():
    png, data = cases.dump(capture([]))
    data["version"] = 1
    with pytest.raises(ValueError, match="record it again"):
        cases.load(data, png)


def test_pointer_is_shared_only_when_asked_and_inside_the_image():
    cap = capture([raw(0, "Save", "Button", -1500, 210)])
    assert build(cap)[0].pointer is None
    assert build(cap, with_pointer=True)[0].pointer == Point(x=-1000, y=500)
    cap.app_rects = [Rect(x=-1900, y=100, width=400, height=300)]  # pointer is outside the crop
    assert build(cap, crop_to_app=True, with_pointer=True)[0].pointer is None


def test_sensitive_fields_lose_their_help_text():
    from cue_sidecar.uia import RawElement as R
    pw = R(0, "Password", "Edit", Rect(x=-1500, y=210, width=200, height=24), True, True, help="Your secret")
    snap, _ = build(capture([pw]), context=True)
    assert (snap.elements[0].name, snap.elements[0].help) == ("", "")


def test_cropped_snapshot_keeps_the_start_button():
    cap = capture([raw(0, "Save", "Button", -1500, 210), raw(1, "Start", "Button", -1920, 1040, 48, 40), raw(2, "Elsewhere", "Button", -300, 900)])
    cap.app_rects = [Rect(x=-1600, y=200, width=1000, height=600)]
    snap, ids = build(cap, crop_to_app=True)
    assert [(e.id, e.name) for e in snap.elements] == [("e1", "Save"), ("e2", "Start")]
    assert ids == {"e1": 0, "e2": 1}
    # Inside the crop (or uncropped), it's listed once, like any other control.
    snap, _ids = build(cap)
    assert [e.name for e in snap.elements].count("Start") == 1
