from PIL import Image

from cue_sidecar.compose import FILL, compose, covered, layers_for, visible_mask
from cue_sidecar.protocol import Rect

AREA = Rect(x=0, y=0, width=100, height=60)
APP, CHAT, MENU, TASKBAR, DESKTOP = 1, 2, 3, 4, 5


def R(x, y, w, h):
    return Rect(x=x, y=y, width=w, height=h)


# Topmost first, like EnumWindows: a menu of the app, a chat window over part of the app,
# the app, the taskbar along the bottom, the desktop under everything.
STACK = [
    (MENU, R(10, 10, 10, 20), 100, "#32768"),
    (CHAT, R(50, 0, 30, 30), 200, "Chrome_WidgetWin_1"),
    (APP, R(0, 0, 70, 50), 100, "Notepad"),
    (TASKBAR, R(0, 50, 100, 10), 300, "Shell_TrayWnd"),
    (DESKTOP, R(0, 0, 100, 60), 300, "Progman"),
]


def mask():
    return visible_mask(AREA, layers_for(STACK, {APP, MENU}))


def test_mask_keeps_the_app_its_menu_and_the_taskbar_only():
    m = mask()
    assert m.getpixel((5, 5)) == 255  # app
    assert m.getpixel((15, 25)) == 255  # its menu
    assert m.getpixel((55, 10)) == 0  # chat window over the app
    assert m.getpixel((60, 45)) == 255  # app below the chat window (and its shadow)
    assert m.getpixel((60, 38)) == 0  # the chat window's shadow
    assert m.getpixel((90, 20)) == 0  # desktop
    assert m.getpixel((90, 55)) == 255  # taskbar


def test_covered():
    m = mask()
    assert covered(m, AREA, R(0, 0, 70, 50))  # the chat window covers the app
    assert not covered(m, AREA, R(0, 50, 100, 10))
    assert not covered(m, AREA, R(500, 500, 10, 10))


def test_compose_greys_out_the_rest_and_patches_covered_app_parts():
    screen = Image.new("RGB", (100, 60), (255, 0, 0))  # what the screen shows: all red
    printed = Image.new("RGB", (74, 54), (0, 0, 255))  # the app drew itself blue, borders included
    out = compose(screen, AREA, mask(), (printed, R(-2, -2, 74, 54), R(0, 0, 70, 50)))
    assert out.getpixel((5, 5)) == (255, 0, 0)  # kept: the screen
    assert out.getpixel((55, 10)) == (0, 0, 255)  # under the chat window: the app's own drawing
    assert out.getpixel((90, 20)) == FILL  # not the app: grey
    assert out.getpixel((90, 55)) == (255, 0, 0)  # taskbar


def test_compose_without_patch_greys_covered_parts():
    screen = Image.new("RGB", (100, 60), (255, 0, 0))
    assert compose(screen, AREA, mask()).getpixel((55, 10)) == FILL


def test_negative_origin_display():
    area = R(-100, 0, 100, 60)
    m = visible_mask(area, [(R(-100, 0, 100, 60), False), (R(-90, 10, 20, 20), True)])
    assert m.getpixel((15, 15)) == 255 and m.getpixel((50, 50)) == 0
