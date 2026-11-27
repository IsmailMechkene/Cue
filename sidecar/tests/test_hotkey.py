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


# --- Ctrl + Alt / Ctrl + Win chords ----------------------------------------------------------------

from cue_sidecar.hotkey import ALT, CHORD_HOLD_S, CHORDS, CTRL, WIN, Chord, DoubleTap  # noqa: E402
from cue_sidecar.sendkeys import KEYEVENTF_KEYUP, KEYEVENTF_UNICODE, key_events  # noqa: E402

LCTRL, RCTRL_, LALT, RALT, LWIN = 0xA2, 0xA3, 0xA4, 0xA5, 0x5B
KEY_T = 0x54


def chord(prefix="talk", mode="hold", keys=CHORDS["CtrlAlt"]):
    return Chord(keys, prefix, mode)


def hold(c, a, b, t0=0.0):
    """Press a then b; returns what fire() says once the hold delay has passed."""
    assert c.feed(a, True, t0) is None
    assert c.feed(b, True, t0 + 0.02) == "arm"
    return c.fire(c.armed_at, t0 + 0.02 + CHORD_HOLD_S)


def test_chord_hold_starts_after_delay_and_ends_on_first_release():
    c = chord()
    assert hold(c, LCTRL, LALT) == "talk_down"
    assert c.feed(LALT, True, 0.5) is None  # auto-repeat
    assert c.feed(LALT, False, 1.0) == "talk_up"
    assert c.feed(LCTRL, False, 1.1) is None


def test_chord_works_in_either_order_and_side():
    c = chord()
    assert hold(c, RALT, RCTRL_) == "talk_down"


def test_chord_released_before_the_delay_never_starts():
    c = chord()
    c.feed(LCTRL, True, 0.0)
    assert c.feed(LALT, True, 0.01) == "arm"
    armed_at = c.armed_at
    c.feed(LALT, False, 0.05)
    assert c.fire(armed_at, 0.01 + CHORD_HOLD_S) is None


def test_altgr_typing_or_another_shortcut_never_starts():
    # AltGr + e arrives as Ctrl + Alt + E within the hold delay.
    c = chord()
    c.feed(LCTRL, True, 0.0)
    assert c.feed(RALT, True, 0.0) == "arm"
    armed_at = c.armed_at
    assert c.feed(0x45, True, 0.05) is None
    assert c.fire(armed_at, CHORD_HOLD_S) is None


def test_another_key_while_talking_cancels():
    c = chord()
    assert hold(c, LCTRL, LALT) == "talk_down"
    assert c.feed(KEY_T, True, 0.6) == "talk_cancel"
    assert c.feed(KEY_T, False, 0.7) is None
    assert c.feed(LALT, False, 0.8) is None  # already cancelled: no talk_up
    c.feed(LCTRL, False, 0.9)
    assert hold(c, LCTRL, LALT, t0=2.0) == "talk_down"  # a fresh press works again


def test_stale_timer_from_an_earlier_press_is_ignored():
    c = chord()
    c.feed(LCTRL, True, 0.0)
    c.feed(LALT, True, 0.0)
    first = c.armed_at
    c.feed(LALT, False, 0.05)
    c.feed(LALT, True, 0.10)
    assert c.fire(first, 0.30) is None
    assert c.fire(c.armed_at, 0.10 + CHORD_HOLD_S) == "talk_down"


def test_chord_tap_mode_toggles():
    c = chord(mode="tap")
    assert hold(c, LCTRL, LALT) == "talk_down"
    c.feed(LALT, False, 0.5)
    c.feed(LCTRL, False, 0.5)
    assert hold(c, LCTRL, LALT, t0=1.0) == "talk_up"


def test_dictation_chord_and_paused():
    c = chord("dictate", keys=(CTRL, WIN))
    assert hold(c, LCTRL, LWIN) == "dictate_down"
    assert c.feed(LWIN, False, 1.0) == "dictate_up"
    c.feed(LCTRL, False, 1.0)
    c.set_paused(True)
    assert c.feed(LCTRL, True, 2.0) is None
    assert c.feed(LWIN, True, 2.0) is None


def test_ctrl_alt_does_not_start_dictation():
    c = chord("dictate", keys=(CTRL, WIN))
    c.feed(LCTRL, True, 0.0)
    assert c.feed(LALT, True, 0.0) is None


def test_double_tap_ctrl():
    d = DoubleTap()
    assert d.feed(LCTRL, True, 0.0) is None
    assert d.feed(LCTRL, False, 0.1) is None
    assert d.feed(RCTRL_, True, 0.3) is None
    assert d.feed(RCTRL_, False, 0.38) == "prompt"
    # A third tap right after doesn't fire again on its own.
    d.feed(LCTRL, True, 0.5)
    assert d.feed(LCTRL, False, 0.55) is None


def test_double_tap_ignores_shortcuts_slow_taps_and_long_holds():
    d = DoubleTap()
    # Ctrl + C, Ctrl + V
    for t, (vk, down) in enumerate([(LCTRL, True), (0x43, True), (0x43, False), (LCTRL, False), (LCTRL, True), (0x56, True), (0x56, False), (LCTRL, False)]):
        assert d.feed(vk, down, t * 0.05) is None
    # too slow between taps
    d.feed(LCTRL, True, 1.0); d.feed(LCTRL, False, 1.1)
    d.feed(LCTRL, True, 1.7)
    assert d.feed(LCTRL, False, 1.8) is None
    # second press held too long
    d.feed(LCTRL, True, 3.0); d.feed(LCTRL, False, 3.1)
    d.feed(LCTRL, True, 3.2)
    assert d.feed(LCTRL, False, 3.9) is None
    # Ctrl + Alt chord in between breaks it
    d.feed(LCTRL, True, 5.0); d.feed(LCTRL, False, 5.1)
    d.feed(LALT, True, 5.15)
    d.feed(LCTRL, True, 5.2)
    assert d.feed(LCTRL, False, 5.3) is None


def test_key_events_are_unicode_and_one_line():
    ev = key_events("a\né")
    assert ev[0] == (0, ord("a"), KEYEVENTF_UNICODE)
    assert ev[1] == (0, ord("a"), KEYEVENTF_UNICODE | KEYEVENTF_KEYUP)
    assert [e[1] for e in ev[::2]] == [ord("a"), ord(" "), ord("é")]
    assert len(key_events("😀")) == 4  # surrogate pair: two code units, down + up each
