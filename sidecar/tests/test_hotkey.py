import pytest

from cue_sidecar.hotkey import VK_BY_KEY, TalkKey

RCTRL = VK_BY_KEY["RightCtrl"]
CAPS = VK_BY_KEY["CapsLock"]
KEY_C = 0x43


def feed(m, *events):
    """events: (vk, down, t) tuples → list of emitted names (None dropped)."""
    out = [m.feed(vk, down, now=t) for vk, down, t in events]
    return [e for e in out if e]


def test_hold_mode_down_up_and_auto_repeat():
    m = TalkKey("RightCtrl", "hold")
    got = feed(m, (RCTRL, True, 0.0), (RCTRL, True, 0.5), (RCTRL, True, 0.6), (RCTRL, False, 2.0))
    assert got == ["talk_down", "talk_up"]


def test_hold_mode_ignores_other_keys_and_stray_up():
    m = TalkKey("RightCtrl", "hold")
    assert feed(m, (KEY_C, True, 0.0), (KEY_C, False, 0.1), (RCTRL, False, 0.2)) == []


def test_hold_mode_chord_ends_press_early():
    m = TalkKey("RightCtrl", "hold")
    got = feed(m, (RCTRL, True, 0.0), (KEY_C, True, 0.1), (KEY_C, False, 0.15), (RCTRL, False, 0.3))
    assert got == ["talk_down", "talk_up"]
    assert not m.talking


def test_hold_mode_keys_after_chord_window_are_ignored():
    m = TalkKey("RightCtrl", "hold")
    got = feed(m, (RCTRL, True, 0.0), (KEY_C, True, 1.0), (RCTRL, False, 2.0))
    assert got == ["talk_down", "talk_up"]


def test_tap_mode_alternates():
    m = TalkKey("F8", "tap")
    f8 = VK_BY_KEY["F8"]
    got = feed(
        m,
        (f8, True, 0.0), (f8, True, 0.3), (f8, False, 0.4),
        (f8, True, 2.0), (f8, False, 2.1),
        (f8, True, 3.0), (f8, False, 3.1),
    )
    assert got == ["talk_down", "talk_up", "talk_down"]


def test_paused_sends_nothing_and_resets():
    m = TalkKey("RightCtrl", "hold")
    assert feed(m, (RCTRL, True, 0.0)) == ["talk_down"]
    m.set_paused(True)
    assert feed(m, (RCTRL, False, 1.0), (RCTRL, True, 2.0), (RCTRL, False, 3.0)) == []
    m.set_paused(False)
    assert feed(m, (RCTRL, False, 4.0)) == []  # stray up from before the pause
    assert feed(m, (RCTRL, True, 5.0), (RCTRL, False, 6.0)) == ["talk_down", "talk_up"]


def test_set_key_switches_and_resets():
    m = TalkKey("RightCtrl", "hold")
    feed(m, (RCTRL, True, 0.0))
    m.set_key("CapsLock", "tap")
    assert feed(m, (RCTRL, False, 1.0), (RCTRL, True, 1.1)) == []
    assert feed(m, (CAPS, True, 2.0), (CAPS, False, 2.1)) == ["talk_down"]
    with pytest.raises(ValueError):
        m.set_key("Space", "hold")


def test_only_caps_lock_is_suppressed():
    m = TalkKey("CapsLock", "hold")
    assert m.suppresses(CAPS)
    assert not m.suppresses(RCTRL)
    m.set_paused(True)
    assert not m.suppresses(CAPS)
    m.set_paused(False)
    m.set_key("RightCtrl", "hold")
    assert not m.suppresses(RCTRL)
