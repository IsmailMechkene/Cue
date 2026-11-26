from app.ai.schema import Answer, Snapshot, Target
from evals.run_evals import inside, point_of

from .conftest import snapshot_dict


def test_point_of_element_and_xy():
    snap = Snapshot.model_validate(snapshot_dict())
    s = snap.scale
    # e2 is at (300, 200) 90x28 physical: centre (345, 214) → image px
    assert point_of(Answer(say="", target=Target(element_id="e2")), snap) == (345 * s, 214 * s)
    assert point_of(Answer(say="", target=Target(x=10, y=20)), snap) == (10, 20)
    assert point_of(Answer(say=""), snap) is None


def test_inside():
    r = {"x": 10, "y": 10, "width": 5, "height": 5}
    assert inside((10, 15), r) and not inside((16, 12), r) and not inside(None, r)
