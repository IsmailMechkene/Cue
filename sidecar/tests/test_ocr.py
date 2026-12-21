"""OCR labels: grouping words, choosing which join the element list, and how build() uses them.
The Windows engine itself isn't called here (see test_ocr_live for a real read)."""

import pytest
from PIL import Image, ImageDraw

from cue_sidecar import ocr
from cue_sidecar.foreground import Window
from cue_sidecar.protocol import Display, Point, Rect
from cue_sidecar.snapshot import OCR_ROLE, Capture, build
from cue_sidecar.uia import RawElement

REGION = Rect(x=0, y=0, width=1000, height=800)


def word(text, x, y, line, w=None, h=14):
    return ocr.Word(text=text, rect=Rect(x=x, y=y, width=w or 8 * len(text), height=h), line=line)


def label(text, x, y, line=0, w=None, h=14):
    return ocr.OcrText(text=text, rect=Rect(x=x, y=y, width=w or 8 * len(text), height=h), line=line)


def named(n, role="Button"):
    """n named elements far from the test labels: makes UI Automation 'rich'."""
    return [(f"Control {i}", role, Rect(x=900, y=10 * i, width=20, height=8)) for i in range(n)]


# --- segments -----------------------------------------------------------------------------------


def test_segments_split_a_toolbar_row_at_wide_gaps():
    # "Edit   Share   Export" read as one line; the words of "Save as" sit close together.
    words = [word("Edit", 10, 50, 0), word("Share", 70, 50, 0), word("Export", 140, 50, 0),
             word("Save", 10, 100, 1, w=30), word("as", 44, 100, 1, w=14)]
    got = {t.text: t.rect for t in ocr.segments(words)}
    assert set(got) == {"Edit", "Share", "Export", "Save as"}
    assert got["Save as"] == Rect(x=10, y=100, width=48, height=14)


def test_segments_keep_word_order_whatever_the_input_order():
    words = [word("world", 60, 10, 0, w=40), word("hello", 10, 10, 0, w=44)]
    assert [t.text for t in ocr.segments(words)] == ["hello world"]


# --- merge --------------------------------------------------------------------------------------


def test_thin_uia_keeps_every_label_except_duplicates_prose_and_content():
    found = [label("Export", 100, 50), label("Play", 200, 50),
             label("A long sentence that is surely a paragraph of text", 10, 300), label("·", 10, 400),
             label("Dear Sam,", 10, 500)]
    elements = [("Export", "Button", Rect(x=95, y=45, width=60, height=24)),
                ("Text Editor", "Document", Rect(x=0, y=480, width=900, height=300))]
    assert [t.text for t in ocr.merge(found, elements, REGION)] == ["Play"]


def test_rich_uia_only_fills_gaps():
    found = [label("Brightness", 100, 50),  # over a named control: UIA has it, OCR may misspell
             label("Night light", 100, 120),  # over nothing: the gap OCR fills
             label("hello", 100, 200),  # in a text box: content
             label("one two three four five six", 100, 260)]  # too many words for a label
    elements = named(30) + [
        ("Brightness slider", "Slider", Rect(x=90, y=40, width=200, height=30)),
        ("", "Edit", Rect(x=90, y=190, width=300, height=30)),
    ]
    assert [t.text for t in ocr.merge(found, elements, REGION)] == ["Night light"]


def test_rich_uia_skips_blocks_of_text():
    # Five stacked lines of code (each split into fragments) and a lone label beside them.
    found = []
    for n in range(5):
        found += [label("from", 100, 300 + n * 20, line=n), label("x import y", 160, 300 + n * 20, line=n)]
    found.append(label("Run", 600, 100, line=9))
    assert [t.text for t in ocr.merge(found, named(30), REGION)] == ["Run"]


def test_labels_outside_the_region_are_dropped_and_order_is_reading_order():
    found = [label("Later", 300, 100), label("First", 10, 100), label("Top", 500, 20), label("Away", 1200, 20)]
    assert [t.text for t in ocr.merge(found, [], REGION)] == ["Top", "First", "Later"]


def test_merge_caps_the_number_of_labels():
    found = [label(f"L{i}", (i % 20) * 45, (i // 20) * 40) for i in range(120)]
    assert len(ocr.merge(found, [], REGION)) == ocr.LIMIT


# --- build ----------------------------------------------------------------------------------------

DISPLAY = Display(id=1, bounds=Rect(x=0, y=0, width=1920, height=1080), scale=1.0)


def capture(raw, words):
    window = Window(hwnd=1, pid=7, exe="app.exe", title="App", class_name="App", rect=Rect(x=0, y=0, width=1920, height=1040), app_name="App")
    return Capture(display=DISPLAY, pointer=Point(x=500, y=500), window=window, image=Image.new("RGB", (1920, 1080), (220, 220, 220)),
                   raw=raw, app_rects=[window.rect], ocr=words)


def raw(i, name, role, x, y, w=80, h=24, password=False):
    return RawElement(index=i, name=name, role=role, rect=Rect(x=x, y=y, width=w, height=h), enabled=True, is_password=password)


def test_build_adds_ocr_labels_after_uia_without_live_ids():
    cap = capture([raw(0, "Save", "Button", 10, 10)], [word("Save", 15, 15, 0), word("Library", 400, 300, 1)])
    snap, ids = build(cap, with_ocr=True)
    assert [(e.id, e.name, e.role) for e in snap.elements] == [("e1", "Save", "Button"), ("e2", "Library", OCR_ROLE)]
    assert ids == {"e1": 0}  # nothing for element_rect to re-read: pointing uses the OCR box


def test_build_leaves_ocr_out_unless_asked():
    cap = capture([], [word("Library", 400, 300, 0)])
    snap, _ids = build(cap)
    assert snap.elements == []


def test_build_hides_ocr_text_over_sensitive_fields_and_masks_account_details():
    cap = capture(
        [raw(0, "Password", "Edit", 100, 100, 300, 30, password=True)],
        [word("hunter2", 110, 108, 0), word("Jane Doe", 600, 500, 1, w=70), word("jane@example.com", 600, 520, 2, w=130),
         word("Jane", 600, 700, 3, w=40), word("Doe", 646, 700, 3, w=30)],
    )
    snap, _ids = build(cap, with_ocr=True)
    names = [e.name for e in snap.elements if e.role == OCR_ROLE]
    assert "hunter2" not in " ".join(names)
    assert names.count("[private]") == 3  # the email, the name above it, and the name elsewhere


def test_build_blurs_an_email_only_ocr_saw():
    img = Image.new("RGB", (1920, 1080), (255, 255, 255))
    ImageDraw.Draw(img).rectangle((600, 520, 730, 534), fill=(0, 0, 0))  # the "text"
    cap = capture([], [word("jane@example.com", 600, 520, 0, w=130)])
    cap.image = img
    snap, _ids = build(cap, with_ocr=True)
    import base64
    import io

    out = Image.open(io.BytesIO(base64.b64decode(snap.image_png))).convert("L")
    x, y = int(665 * snap.scale), int(527 * snap.scale)
    assert out.getpixel((x, y)) > 40  # no longer solid black: blurred


@pytest.mark.skipif(not ocr.Reader().available, reason="no Windows OCR on this machine")
def test_ocr_live_reads_rendered_text():
    from PIL import ImageFont

    img = Image.new("RGB", (400, 80), (255, 255, 255))
    try:
        font = ImageFont.truetype("segoeui.ttf", 20)
    except OSError:
        pytest.skip("no Segoe UI")
    # Two buttons' labels, as far apart as on a toolbar.
    draw = ImageDraw.Draw(img)
    draw.text((20, 25), "Export", fill=(0, 0, 0), font=font)
    draw.text((160, 25), "Settings", fill=(0, 0, 0), font=font)
    words = ocr.Reader().read(img, Rect(x=100, y=200, width=400, height=80))
    texts = [t.text for t in ocr.segments(words)]
    assert texts == ["Export", "Settings"]
    assert all(t.rect.x >= 100 and t.rect.y >= 200 for t in ocr.segments(words))  # screen coordinates
