import pytest

from app.ai import windows_settings as ws
from app.ai.prompts import build_messages
from app.ai.schema import AskRequest, Snapshot

from .conftest import snapshot_dict


@pytest.mark.parametrize(
    ("given", "expected"),
    [("10", "10"), ("11", "11"), ("10.0.19045", "10"), ("10.0.22631", "11"), ("10.0.26100.1", "11"), ("", None), (None, None), ("6.1.7601", None)],
)
def test_windows_version(given, expected):
    assert ws.windows_version(given) == expected


@pytest.mark.parametrize(
    ("question", "topic"),
    [
        ("How can I change the brightness?", "brightness"),
        ("Looking to change the brightness.", "brightness"),
        ("How can I change the default browser to Google instead of Brave?", "default browser and apps"),
        ("How do I check if I have new updates for Windows?", "windows update"),
        ("How can I choose the language?", "display language"),
        ("How do I stop apps from using my microphone?", "microphone privacy"),
        ("Comment changer la luminosité ?", "brightness"),
        ("How do I turn on dark mode?", "dark mode and colours"),
    ],
)
def test_matching_finds_the_topic(question, topic):
    assert topic in [t.name for t in ws.matching(question)]


def test_app_questions_get_no_reference():
    for q in ("How do I install a new extension?", "How can I change the font?", "Close this tab"):
        assert ws.reference(q, "10") is None


def test_words_inside_other_words_dont_match():
    assert ws.matching("How do I use the Datepicker?") == []  # not "date"
    assert ws.matching("Open PowerPoint") == []  # not "power"


def test_reference_uses_the_right_version():
    ten = ws.reference("change the brightness", "10")
    eleven = ws.reference("change the brightness", "11")
    assert "Change brightness for the built-in display" in ten and "Windows 11" not in ten
    assert "Quick Settings" in eleven and "built-in display" not in eleven
    assert "external monitor" in ten  # the note comes along
    both = ws.reference("change the brightness", None)
    assert "Windows 10" in both and "Windows 11" in both


def test_app_level_topics_need_the_question_to_be_about_windows():
    # "Make the text bigger" in Notepad is about Notepad; on the desktop or naming Windows, it's Windows.
    assert ws.reference("How do I make the text bigger?", "10", app_name="Notepad") is None
    assert ws.reference("How do I make the text bigger?", "10", app_name="Desktop") is not None
    assert ws.reference("How do I make the text bigger in Windows?", "10", app_name="Notepad") is not None
    assert ws.reference("How do I update the extension?", "10", app_name="VS Code") is None
    # Topics that only exist in Windows come through from any app.
    assert ws.reference("How can I change the brightness?", "10", app_name="VS Code") is not None


def test_ready_made_steps():
    outside = ws.reference("How can I change the brightness?", "10", start_id="e97", app_name="VS Code")
    assert "Start is element_id e97" in outside
    assert "1. Start | 2. Settings | 3. System | 4. Display | 5. Change brightness for the built-in display." in outside
    inside = ws.reference("How do I change my default browser?", "10", settings_open=True, app_name="Settings")
    assert "1. Apps | 2. Default apps | 3. Web browser." in inside
    assert "The tile named Search is a category" in inside
    # Version unknown: both rows, no steps (they would differ).
    assert "answer kind" not in ws.reference("change the brightness", None)


def test_labels_drop_notes_and_alternatives():
    assert ws.labels("System > Display > Brightness (slider); also Quick Settings") == ["System", "Display", "Brightness"]


def test_reference_is_capped():
    q = "brightness, sound, wifi, bluetooth, dark mode, language and the taskbar"
    assert len(ws.matching(q)) == ws.MAX_TOPICS


def test_prompt_carries_the_reference_only_when_it_applies():
    snap = Snapshot.model_validate(snapshot_dict())

    def text(question):
        msgs = build_messages(AskRequest(question=question, snapshot=snap, windows="10.0.19045"))
        return msgs[-1]["content"][-1]["text"]

    assert "Windows Settings reference for Windows 10" in text("How can I change the brightness?")
    assert "Windows Settings reference" not in text("How do I install a new extension?")
    no_shot = build_messages(AskRequest(question="check for windows updates", windows="11"))[-1]["content"][-1]["text"]
    assert "Windows Update (last in the left list)" in no_shot
