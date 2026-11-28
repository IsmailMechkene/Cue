import json

import pytest
from pydantic import ValidationError

from app.ai.parse import SayStream, answer
from app.ai.schema import FALLBACK_SAY, AskRequest, Target


def raw(**kw):
    base = {"say": "Click Export.", "kind": "point", "element_id": None, "x": None, "y": None, "irreversible": False, "steps": []}
    base.update(kw)
    return json.dumps(base)


def test_element_target(req):
    a = answer(raw(element_id="e2"), req)
    assert a.wire() == {"say": "Click Export.", "target": {"element_id": "e2"}, "irreversible": False, "steps": [], "kind": "point", "follow_ups": []}


def test_point_target_inside_image(req):
    assert answer(raw(x=100.25, y=50), req).target == Target(x=100.2, y=50)


@pytest.mark.parametrize(
    "fields",
    [{"element_id": "e99"}, {"x": 5000, "y": 10}, {"x": -1, "y": 10}, {"x": 10, "y": None}],
)
def test_unknown_or_out_of_bounds_targets_become_not_found(req, fields):
    a = answer(raw(**fields), req)
    assert a.target is None and a.kind == "point" and a.say == "Click Export."


def test_unknown_id_falls_back_to_point(req):
    assert answer(raw(element_id="e99", x=10, y=10), req).target == Target(x=10, y=10)


def test_info_answer_keeps_kind(req):
    a = answer(raw(say="That's the autosave icon.", kind="info"), req)
    assert a.kind == "info" and a.target is None


def test_info_with_a_real_target_is_a_point(req):
    assert answer(raw(kind="info", element_id="e1"), req).kind == "point"


def test_steps_make_a_guide_and_lend_the_first_target(req):
    steps = [
        {"say": "Open File.", "element_id": "e1", "x": None, "y": None, "irreversible": False},
        {"say": "Choose Export.", "element_id": None, "x": None, "y": None, "irreversible": False},
        {"say": "Click Save.", "element_id": None, "x": None, "y": None, "irreversible": True},
    ]
    a = answer(raw(say="Three clicks.", steps=steps), req)
    assert a.target == Target(element_id="e1")
    assert [s.say for s in a.steps] == ["Open File.", "Choose Export.", "Click Save."]
    assert a.steps[2].irreversible and a.steps[1].target is None


def test_a_single_step_is_not_a_guide(req):
    steps = [{"say": "Open File.", "element_id": "e1", "x": None, "y": None, "irreversible": False}]
    assert answer(raw(steps=steps), req).steps == []


def test_follow_ups_are_short_distinct_and_at_most_three(req):
    asked = ["  How do I undo that? ", "how do i undo that?", "", "x" * 49, "Export as PDF", "Change the size", "One more"]
    assert answer(raw(follow_ups=asked), req).follow_ups == ["How do I undo that?", "Export as PDF", "Change the size"]
    assert answer(raw(), req).follow_ups == []

def test_fenced_json_is_accepted(req):
    assert answer("```json\n" + raw(element_id="e2") + "\n```", req).target == Target(element_id="e2")


@pytest.mark.parametrize("bad", ["", "not json", "[1, 2]", '{"say": 3}', '{"kind": "nope"}'])
def test_garbage_becomes_safe_fallback(req, bad):
    a = answer(bad, req)
    assert a.target is None and a.steps == []
    assert a.say == FALLBACK_SAY


def test_no_snapshot_means_no_target():
    req = AskRequest(question="hi")
    assert answer(raw(element_id="e2", x=1, y=1), req).target is None


def test_request_validation():
    with pytest.raises(ValidationError):
        AskRequest.model_validate({"question": ""})
    with pytest.raises(ValidationError):
        AskRequest.model_validate({"question": "q", "turns": [{"question": "a", "answer": "b"}] * 5})
    with pytest.raises(ValidationError):
        AskRequest.model_validate({"question": "q", "guide": {"steps": ["a"], "index": 1}})
    with pytest.raises(ValidationError):
        Target()


def feed_all(text, sizes):
    s, out, i = SayStream(), [], 0
    for n in sizes:
        out.append(s.feed(text[i : i + n]))
        i += n
    out.append(s.feed(text[i:]))
    return out


def test_say_stream_handles_split_chunks_and_escapes():
    text = '{"say": "Click \\"Export\\" \\u2192 then\\nSave \\ud83d\\ude00", "kind": "point", "steps": [{"say": "no"}]}'
    whole = json.loads(text)["say"]
    for size in (1, 2, 3, 7, 1000):
        parts = feed_all(text, [size] * (len(text) // size))
        assert "".join(parts) == whole


def test_say_stream_ignores_text_before_say():
    s = SayStream()
    assert s.feed('{"kind": "point", ') == ""
    assert s.feed('"say": "Hi') == "Hi"
    assert s.feed('!"}') == "!"
    assert s.feed('{"say": "again"}') == ""


def guide_req(index=1):
    from .conftest import snapshot_dict

    return AskRequest.model_validate(
        {"question": "Export as PDF", "snapshot": snapshot_dict(), "guide": {"steps": ["Open File.", "Click Export."], "index": index}}
    )


def graw(**kw):
    base = {"say": "Click Export.", "status": "ready", "element_id": None, "x": None, "y": None, "irreversible": False}
    base.update(kw)
    return json.dumps(base)


def test_guide_ready_with_target():
    a = answer(graw(element_id="e2"), guide_req())
    assert a.guide_status == "ready" and a.target == Target(element_id="e2")
    assert a.wire()["guide_status"] == "ready"


def test_guide_done_and_off_track_carry_no_target():
    for status in ("done", "off_track"):
        a = answer(graw(status=status, element_id="e2", irreversible=True), guide_req())
        assert a.guide_status == status and a.target is None and not a.irreversible


def test_guide_garbage_is_ready_without_target():
    a = answer("nope", guide_req())
    assert a.guide_status == "ready" and a.target is None


def test_plain_answers_have_no_guide_status(req):
    assert "guide_status" not in answer(raw(element_id="e2"), req).wire()


def test_points_snap_to_the_element_under_them(req):
    s = req.snapshot.scale
    # Inside e2 (Export, physical 300,200 90x28) → becomes e2.
    assert answer(raw(x=320 * s, y=210 * s), req).target == Target(element_id="e2")
    # Empty space stays a point.
    assert answer(raw(x=1000, y=700), req).target == Target(x=1000, y=700)


def test_points_dont_snap_to_containers():
    from .conftest import snapshot_dict

    big = {"id": "e9", "name": "Document", "role": "Document", "rect": {"x": 0, "y": 100, "width": 1920, "height": 900}}
    r = AskRequest.model_validate({"question": "q", "snapshot": snapshot_dict([big])})
    assert answer(raw(x=500, y=400), r).target == Target(x=500, y=400)
