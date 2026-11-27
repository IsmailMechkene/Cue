from cue_sidecar.mouse import DOWN, SINCE_LAST, is_down, logical, new_presses


def test_down_now_or_since_last_poll_counts():
    assert is_down(DOWN)
    assert is_down(SINCE_LAST)  # a click that came and went between two polls
    assert not is_down(0)


def test_only_new_presses_are_clicks():
    up = {"left": False, "right": False, "middle": False}
    assert new_presses(up, {**up, "left": True}) == ["left"]
    assert new_presses({**up, "left": True}, {**up, "left": True}) == []  # still held
    assert new_presses({**up, "left": True}, up) == []  # released
    assert new_presses(up, {"left": True, "right": True, "middle": False}) == ["left", "right"]


def test_swapped_buttons_report_what_the_app_sees():
    assert logical("left", swapped=False) == "left"
    assert logical("left", swapped=True) == "right"
    assert logical("right", swapped=True) == "left"
    assert logical("middle", swapped=True) == "middle"
