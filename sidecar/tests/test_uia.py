import sys

import pytest

from cue_sidecar.protocol import Point, Rect
from cue_sidecar.uia import NAME_MAX, RawElement, clean_name, parents, select, state_of

DISPLAY = Rect(x=0, y=0, width=1920, height=1080)


def raw(i, role, name="", x=10, y=10, w=80, h=24, enabled=True, pw=False):
    return RawElement(i, name, role, Rect(x=x, y=y, width=w, height=h), enabled, pw)


def test_keeps_interactive_and_named_labels_in_tree_order():
    got = select(
        [
            raw(0, "Pane", "", 0, 0, 1920, 1040),  # unnamed layout
            raw(1, "Button", "", 100, 0, 32, 32),  # icon button: kept without a name
            raw(2, "Text", "Font size", 200, 0),
            raw(3, "Text", ""),  # unnamed text: dropped
            raw(4, "ScrollBar", "Vertical"),  # never
            raw(5, "Document", "Page 1", 0, 100, 1900, 900),  # big named container: dropped
            raw(6, "Group", "Paragraph", 300, 0, 200, 90),  # small named group: kept
            raw(7, "Edit", "Password", 400, 400, pw=True),
        ],
        DISPLAY,
    )
    assert [(e.id, e.role, e.name) for e, _ in got] == [
        ("e1", "Button", ""),
        ("e2", "Text", "Font size"),
        ("e3", "Group", "Paragraph"),
        ("e4", "Edit", "Password"),
    ]
    assert [i for _, i in got] == [1, 2, 6, 7]
    assert got[3][0].is_password


def test_drops_offscreen_tiny_and_duplicates():
    got = select(
        [
            raw(0, "Button", "Left screen", x=-500),
            raw(1, "Button", "Dot", w=1, h=1),
            raw(2, "Group", "Save", 10, 10),
            raw(3, "Button", "Save", 10, 10),  # same label and bounds as the group
            raw(4, "Button", "Save", 10, 60),  # same label elsewhere: kept
        ],
        DISPLAY,
    )
    assert [(e.role, e.rect.y) for e, _ in got] == [("Group", 10), ("Button", 60)]


def test_limit_prefers_interactive_near_pointer_but_keeps_tree_order():
    items = [raw(i, "Text", f"label {i}", x=i * 10) for i in range(5)]
    items += [raw(5 + i, "Button", f"b{i}", x=1000 + i * 100) for i in range(5)]
    got = select(items, DISPLAY, pointer=Point(x=1000, y=10), limit=6)
    # All 5 buttons win over labels; the 6th slot goes to the label nearest the pointer.
    assert [e.name for e, _ in got] == ["label 4", "b0", "b1", "b2", "b3", "b4"]
    assert [e.id for e, _ in got] == [f"e{i}" for i in range(1, 7)]


def test_clean_name():
    assert clean_name("  Save\n as… \t") == "Save as…"
    long = clean_name("x" * 500)
    assert len(long) == NAME_MAX and long.endswith("…")


@pytest.mark.skipif(sys.platform != "win32", reason="Windows only")
def test_collect_and_requery_a_real_window():
    from cue_sidecar.foreground import window_at
    from cue_sidecar.uia import UiaClient

    win = window_at(DISPLAY.width // 2, DISPLAY.height // 2)
    assert win is not None
    client = UiaClient()
    elements = client.collect(win.hwnd, DISPLAY, None, chromium=win.class_name.startswith("Chrome_WidgetWin"))
    assert len(elements) <= 300
    if elements:
        assert client.element_rect(elements[0].id) is not None
    assert client.element_rect("e999999") is None


def test_state_from_pattern_values():
    unsupported = object()  # UIA hands back a "not supported" COM object
    assert state_of(1, unsupported, False) == "on"
    assert state_of(unsupported, 0, unsupported) == "collapsed"
    assert state_of(None, 3, True) == "selected"  # 3 = leaf, nothing to expand
    assert state_of(0, 1, True) == "off, expanded, selected"
    assert state_of(True, None, None) == ""  # a bool is not a toggle state


def test_parent_is_the_smallest_named_container_around_it():
    items = [
        raw(0, "Pane", "Ribbon", 0, 0, 1000, 120),
        raw(1, "Group", "Font", 10, 10, 300, 100),
        raw(2, "Button", "Bold", 20, 20, 24, 24),
        raw(3, "Button", "Share", 900, 20, 60, 24),
        raw(4, "Group", "", 890, 10, 100, 50),  # unnamed: no
        raw(5, "Window", "App", 0, 0, 1920, 1080),  # whole app: no
        raw(6, "Button", "Close", 1800, 0, 40, 30),
    ]
    kept = [items[2], items[3], items[6]]
    assert parents(kept, items, DISPLAY) == {2: 'Group "Font"', 3: 'Pane "Ribbon"'}


def test_context_reaches_elements_only_when_asked():
    el = RawElement(0, "Bold", "Button", Rect(x=20, y=20, width=24, height=24), True, False, help="Bold (Ctrl+B)", shortcut="Ctrl+B", state="on", focused=True)
    plain = select([el], DISPLAY)[0][0]
    assert (plain.help, plain.state, plain.focused) == ("", "", False)
    rich = select([el], DISPLAY, context=True)[0][0]
    assert rich.parent == ""  # containers only with with_parents
    assert (rich.help, rich.shortcut, rich.state, rich.focused) == ("Bold (Ctrl+B)", "Ctrl+B", "on", True)
