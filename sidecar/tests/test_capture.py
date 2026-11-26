import sys

import pytest
from PIL import Image

from cue_sidecar.capture import fit, for_model, png_bytes


@pytest.mark.parametrize(
    ("size", "expected"),
    [
        ((3840, 2160), (1568, 882)),
        ((1920, 1080), (1568, 882)),
        ((1080, 1920), (882, 1568)),  # portrait
        ((1280, 720), (1280, 720)),  # already small: never upscaled
    ],
)
def test_fit(size, expected):
    assert fit(size)[0] == expected


def test_for_model_scale_maps_back():
    img, scale = for_model(Image.new("RGB", (3840, 2160)))
    assert img.size == (1568, 882)
    assert scale == pytest.approx(1568 / 3840)
    # The right edge of the image maps back to the right edge of the display.
    assert img.size[0] / scale == pytest.approx(3840)


def test_png_bytes_is_png():
    assert png_bytes(Image.new("RGB", (4, 4))).startswith(b"\x89PNG")


@pytest.mark.skipif(sys.platform != "win32", reason="Windows only")
def test_grab_primary_display():
    from cue_sidecar.capture import grab
    from cue_sidecar.displays import list_displays

    d = list_displays()[0]
    img = grab(d.bounds)
    assert img.size == (d.bounds.width, d.bounds.height)
