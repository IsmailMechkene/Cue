import sys

import pytest

from cue_sidecar.displays import display_at, list_displays, number
from cue_sidecar.protocol import Display, Rect


def disp(x, y, w, h, scale=1.0, primary=False):
    return Display(id=0, bounds=Rect(x=x, y=y, width=w, height=h), scale=scale, primary=primary)


# 4K laptop panel at 150 % (primary) with a 1080p monitor at 100 % to its left, top-aligned.
MIXED = number([disp(-1920, 0, 1920, 1080), disp(0, 0, 3840, 2160, scale=1.5, primary=True)])


def test_number_puts_primary_first():
    assert [d.id for d in MIXED] == [1, 2]
    assert MIXED[0].primary and MIXED[0].scale == 1.5
    assert MIXED[1].bounds.x == -1920


@pytest.mark.parametrize(
    ("x", "y", "expected"),
    [
        (0, 0, 1),  # origin of the primary
        (3839, 2159, 1),  # last pixel of the primary
        (-1, 0, 2),  # first pixel left of it: the negative-origin monitor
        (-1920, 1079, 2),
        (-500, 1500, 2),  # below the shorter left monitor: nearest is still the left one
        (5000, 100, 1),  # far right of everything
        (-3000, -50, 2),
    ],
)
def test_display_at(x, y, expected):
    assert display_at(MIXED, x, y).id == expected


def test_display_at_needs_displays():
    with pytest.raises(ValueError):
        display_at([], 0, 0)


@pytest.mark.skipif(sys.platform != "win32", reason="Windows only")
def test_list_displays_on_this_machine():
    ds = list_displays()
    assert ds and ds[0].primary
    assert all(d.bounds.width > 0 and d.bounds.height > 0 and d.scale >= 1 for d in ds)
