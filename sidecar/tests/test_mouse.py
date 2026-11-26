from cue_sidecar.mouse import LLMHF_INJECTED, WM_LBUTTONDOWN, WM_MBUTTONDOWN, WM_RBUTTONDOWN, click_event

WM_MOUSEMOVE, WM_LBUTTONUP = 0x200, 0x202


def test_downs_become_click_events():
    assert click_event(WM_LBUTTONDOWN, -1200, 40) == {"x": -1200, "y": 40, "button": "left"}
    assert click_event(WM_RBUTTONDOWN, 5, 6)["button"] == "right"
    assert click_event(WM_MBUTTONDOWN, 5, 6)["button"] == "middle"


def test_moves_ups_and_injected_are_ignored():
    assert click_event(WM_MOUSEMOVE, 1, 1) is None
    assert click_event(WM_LBUTTONUP, 1, 1) is None
    assert click_event(WM_LBUTTONDOWN, 1, 1, flags=LLMHF_INJECTED) is None


def test_injected_clicks_count_only_when_allowed():
    assert click_event(WM_LBUTTONDOWN, 1, 1, flags=LLMHF_INJECTED, allow_injected=True) == {"x": 1, "y": 1, "button": "left"}
