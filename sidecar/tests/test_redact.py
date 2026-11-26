import pytest
from PIL import Image, ImageDraw

from cue_sidecar.protocol import Element, Rect
from cue_sidecar.redact import apply, is_sensitive, scrub, sensitive_rects, to_image


def el(name, role="Edit", pw=False, x=0, y=0, w=100, h=20, eid="e1"):
    return Element(id=eid, name=name, role=role, rect=Rect(x=x, y=y, width=w, height=h), is_password=pw)


@pytest.mark.parametrize(
    ("element", "expected"),
    [
        (el("", pw=True), True),
        (el("Card number"), True),
        (el("CVV"), True),
        (el("Security code"), True),
        (el("IBAN"), True),
        (el("Enter your PIN"), True),
        (el("One-time code"), True),
        (el("Numéro de carte"), True),
        (el("Mot de passe"), True),
        (el("Kartennummer"), True),
        (el("Search"), False),
        (el("Pin to taskbar", role="MenuItem"), False),
        (el("Pin tab"), False),
        (el("Card number", role="Text"), False),  # the label itself, not the input
        (el("Password", role="Text"), False),
        (el("Show password", role="CheckBox"), False),
    ],
)
def test_is_sensitive(element, expected):
    assert is_sensitive(element) is expected


def test_scrub_drops_only_sensitive_names():
    els = [el("Card number", eid="e1"), el("Search", eid="e2"), el("secret", pw=True, eid="e3")]
    out = scrub(els)
    assert [e.name for e in out] == ["", "Search", ""]
    assert [e.id for e in out] == ["e1", "e2", "e3"]
    assert sensitive_rects(els) == [els[0].rect, els[2].rect]


def test_to_image_maps_pads_and_clips():
    origin = Rect(x=-1920, y=0, width=1920, height=1080)
    box = to_image(Rect(x=-1900, y=10, width=100, height=20), origin, 0.5, (960, 540), pad=4)
    assert box == (8, 3, 63, 18)
    assert to_image(Rect(x=0, y=0, width=10, height=10), origin, 0.5, (960, 540), pad=0) is None


def test_apply_blurs_inside_and_leaves_outside_untouched():
    img = Image.new("RGB", (200, 100), "white")
    draw = ImageDraw.Draw(img)
    for x in range(20, 120, 4):  # black stripes = "text" in the field
        draw.line([(x, 30), (x, 50)], fill="black")
    draw.rectangle([150, 70, 190, 90], fill="red")  # something outside the field

    out = apply(img, [Rect(x=20, y=30, width=100, height=20)], Rect(x=0, y=0, width=200, height=100), 1.0)

    inside = [out.getpixel((x, 40))[0] for x in range(24, 116)]
    # The stripes are gone: neighbouring columns differ by a few levels, not 255.
    assert max(abs(a - b) for a, b in zip(inside, inside[1:])) < 16
    assert out.getpixel((170, 80)) == (255, 0, 0)
    assert out.getpixel((5, 5)) == (255, 255, 255)
    assert img.getpixel((20, 40)) == (0, 0, 0)  # the input image is not modified


def test_apply_without_rects_returns_same_image():
    img = Image.new("RGB", (4, 4))
    assert apply(img, [], Rect(x=0, y=0, width=4, height=4), 1.0) is img
