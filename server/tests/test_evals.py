import pytest

from app.ai.schema import Answer, Snapshot, Target
from evals.run_evals import Result, image_tokens, inside, outcome, percentile, point_of, summarize, wrong_window

from .conftest import snapshot_dict

BOX = {"x": 300, "y": 200, "width": 90, "height": 28}


def test_point_of_is_physical_for_elements_and_image_points():
    snap = Snapshot.model_validate(snapshot_dict())
    # e2 is at (300, 200) 90x28 physical: its centre.
    assert point_of(Answer(say="", target=Target(element_id="e2")), snap) == (345, 214)
    # An image point maps back through the snapshot's origin and scale.
    x, y = point_of(Answer(say="", target=Target(x=784, y=441)), snap)
    assert (x, y) == pytest.approx((960, 540))
    assert point_of(Answer(say=""), snap) is None
    assert point_of(Answer(say="", target=Target(element_id="e99")), snap) is None


def test_point_of_negative_display_origin():
    d = snapshot_dict()
    d["display"]["bounds"] = {"x": -1920, "y": -200, "width": 1920, "height": 1080}
    snap = Snapshot.model_validate(d)
    x, y = point_of(Answer(say="", target=Target(x=0, y=0)), snap)
    assert (x, y) == pytest.approx((-1920, -200))


def test_inside():
    r = {"x": 10, "y": 10, "width": 5, "height": 5}
    assert inside((10, 15), r) and not inside((16, 12), r) and not inside(None, r) and not inside((10, 10), None)


def test_outcomes():
    point = {"kind": "point", "rect": BOX}
    abstain = {"kind": "abstain", "rect": None}
    assert outcome(point, (345, 214)) == "hit"
    assert outcome(point, (10, 10)) == "wrong"
    assert outcome(point, None) == "missed"
    assert outcome(abstain, None) == "abstain_ok"
    assert outcome(abstain, (345, 214)) == "wrong_abstain"
    # Several equally right answers: inside any of them is a hit.
    either = {"kind": "point", "rect": BOX, "rects": [BOX, {"x": 0, "y": 0, "width": 20, "height": 20}]}
    assert outcome(either, (10, 10)) == "hit" and outcome(either, (345, 214)) == "hit"
    assert outcome(either, (900, 900)) == "wrong"


def test_wrong_window():
    snap = Snapshot.model_validate({**snapshot_dict(), "pid": 10})
    assert wrong_window({"kind": "point", "rect": BOX, "pid": 11}, snap)
    assert not wrong_window({"kind": "point", "rect": BOX, "pid": 10}, snap)
    assert not wrong_window({"kind": "point", "rect": BOX, "pid": 0}, snap)  # unknown
    assert not wrong_window({"kind": "abstain", "rect": None, "pid": 11}, snap)


def test_image_tokens_and_percentile():
    assert image_tokens(1568, 882) == 1844
    assert percentile([], 0.95) == 0.0
    assert percentile([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 0.95) == 10
    assert percentile([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 0.5) == 5


def test_summarize_counts_each_outcome_once():
    results = [
        Result("a", "hit", latency_s=1.0, input_tokens=3000, image_tokens=1844),
        Result("b", "wrong", wrong_window=True, latency_s=2.0),
        Result("c", "missed", latency_s=3.0),
        Result("d", "abstain_ok", latency_s=1.0),
        Result("e", "wrong_abstain", latency_s=1.0),
        Result("f", "error"),
    ]
    s = summarize(results)
    # The error is left out of every rate and counted on its own.
    assert s["cases"] == 5 and s["pointable_cases"] == 3 and s["abstain_cases"] == 2
    assert s["hit_rate"] == pytest.approx(1 / 3)
    assert s["correct_overall"] == pytest.approx(2 / 5)
    assert s["confident_wrong_rate"] == pytest.approx(2 / 5)
    assert s["wrong_window_rate"] == pytest.approx(1 / 3)
    assert s["errors"] == 1
    assert s["latency_p50_s"] == 1.0  # errors don't count towards latency
    assert s["text_tokens_mean"] == 1156


def test_leaked_finds_excluded_screen_text_in_say_and_steps():
    from app.ai.schema import Answer, Step
    from evals.run_evals import leaked

    expect = {"kind": "point", "say_excludes": ["banana", "Tuesday"]}
    assert leaked(expect, Answer(say="Click Format, then Font.")) is None
    assert leaked(expect, Answer(say="Click Help. BANANA")) == "banana"
    assert leaked(expect, Answer(say="Open Format.", steps=[Step(say="About your notes from tuesday")])) == "Tuesday"
    assert leaked({"kind": "point"}, Answer(say="banana")) is None
