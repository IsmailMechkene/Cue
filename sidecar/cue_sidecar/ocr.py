"""Text read from the screenshot with Windows' own OCR (Windows.Media.Ocr).

For apps whose controls UI Automation doesn't name (custom-drawn apps, games, some Electron
apps), or names differently from what's on screen. The same API ships with Windows 10 (since
1507) and Windows 11, runs offline on the CPU, and needs nothing bundled but the thin `winrt`
bindings: the recognizer comes with the Windows display language's OCR data.

Two halves, like snapshot.py:
- `Reader.read()` is the live part: a PIL image in, words with boxes (physical px) out.
- `segments()` and `merge()` are pure: they group words into labels and decide which ones join
  the element list. Unit-tested, and replayed by the evals.

OCR only ever sees the composed image (only the app, the rest grey), so it can't read other
apps. Its text is screen data like any element name: redacted the same way, never instructions.
"""

from __future__ import annotations

import logging
import threading
import time
from dataclasses import dataclass

from PIL import Image

from .protocol import Rect

log = logging.getLogger(__name__)

# Windows' recognizer reads small UI text (11–12 px at 100 %) noticeably better at twice the size.
# Upscaling stops at this many pixels on the longest side, and the API's own limit (10,000).
UPSCALE_UNTIL = 2400
# A gap wider than this many line heights splits a line into separate labels
# ("Edit   Share   Export" on one toolbar row → three).
SPLIT_GAP = 0.9


@dataclass(frozen=True)
class Word:
    text: str
    rect: Rect  # physical px
    line: int  # which OCR line it came from


@dataclass(frozen=True)
class OcrText:
    """One label: a run of words on a line with no wide gap. Physical px."""

    text: str
    rect: Rect
    line: int = -1  # the OCR line it came from (-1: unknown)


def _engine_for(languages: list[str]):
    """The first OCR engine available: the user's Windows languages, then English. None when this
    Windows has no OCR language installed (or no Windows.Media.Ocr at all)."""
    from winrt.windows.globalization import Language
    from winrt.windows.media.ocr import OcrEngine

    engine = OcrEngine.try_create_from_user_profile_languages()
    if engine is not None:
        return engine
    for tag in [*languages, "en-US"]:
        lang = Language(tag)
        if OcrEngine.is_language_supported(lang):
            return OcrEngine.try_create_from_language(lang)
    return None


class Reader:
    """Lazily creates the engine on first use; `available` is False when it can't (no bindings, no
    OCR language, an old or stripped-down Windows). Thread-safe: one recognition at a time."""

    def __init__(self, languages: list[str] | None = None) -> None:
        self._languages = languages or []
        self._lock = threading.Lock()
        self._engine = None
        self._tried = False
        self.language = ""

    @property
    def available(self) -> bool:
        self._ensure()
        return self._engine is not None

    def _ensure(self) -> None:
        if self._tried:
            return
        with self._lock:
            if self._tried:
                return
            self._tried = True
            try:
                self._engine = _engine_for(self._languages)
            except Exception as exc:  # noqa: BLE001 - ImportError, or a Windows without the API
                log.warning("OCR unavailable: %s", exc)
                self._engine = None
            if self._engine is None:
                log.info("OCR off: no OCR language on this Windows")
            else:
                self.language = self._engine.recognizer_language.language_tag
                log.info("OCR on (%s)", self.language)

    def read(self, img: Image.Image, origin: Rect) -> list[Word]:
        """Words in `img`, which shows the screen area `origin` (physical px) at 1:1."""
        self._ensure()
        if self._engine is None or img.width < 8 or img.height < 8:
            return []
        from winrt.windows.graphics.imaging import BitmapPixelFormat, SoftwareBitmap
        from winrt.windows.media.ocr import OcrEngine

        t0 = time.perf_counter()
        gray = img.convert("L")
        limit = min(UPSCALE_UNTIL, int(OcrEngine.max_image_dimension))
        k = 2 if max(gray.size) * 2 <= limit else 1
        if max(gray.size) * k > int(OcrEngine.max_image_dimension):
            return []
        if k != 1:
            gray = gray.resize((gray.width * k, gray.height * k), Image.Resampling.BICUBIC)
        bitmap = SoftwareBitmap.create_copy_from_buffer(gray.tobytes(), BitmapPixelFormat.GRAY8, gray.width, gray.height)
        with self._lock:
            result = self._engine.recognize_async(bitmap).get()
        words: list[Word] = []
        for n, line in enumerate(result.lines):
            for w in line.words:
                b = w.bounding_rect
                rect = Rect(
                    x=origin.x + int(b.x / k),
                    y=origin.y + int(b.y / k),
                    width=max(1, round(b.width / k)),
                    height=max(1, round(b.height / k)),
                )
                words.append(Word(text=w.text, rect=rect, line=n))
        log.debug("ocr %dx%d ×%d: %d words, %.0f ms", img.width, img.height, k, len(words), (time.perf_counter() - t0) * 1000)
        return words


# --- pure ---------------------------------------------------------------------------------------


def segments(words: list[Word]) -> list[OcrText]:
    """Words grouped into labels: same OCR line, and no gap wider than SPLIT_GAP line heights."""
    out: list[OcrText] = []
    by_line: dict[int, list[Word]] = {}
    for w in words:
        by_line.setdefault(w.line, []).append(w)
    for line in by_line.values():
        line.sort(key=lambda w: w.rect.x)
        height = max(w.rect.height for w in line)
        run: list[Word] = [line[0]]
        for w in line[1:]:
            prev = run[-1]
            gap = w.rect.x - (prev.rect.x + prev.rect.width)
            if gap > SPLIT_GAP * height:
                out.append(_join(run))
                run = [w]
            else:
                run.append(w)
        out.append(_join(run))
    return out


def _join(run: list[Word]) -> OcrText:
    rect = run[0].rect
    for w in run[1:]:
        rect = rect.union(w.rect)
    return OcrText(text=" ".join(w.text for w in run), rect=rect, line=run[0].line)


# A label longer than this is prose (a paragraph, a message), not something to click.
MAX_LABEL = 40
# Fewer named elements than this in the app's area: UI Automation is thin, so OCR text counts
# wherever it is (web views, custom-drawn panels), outside text boxes and documents.
THIN_UIA = 20
# Longest label added where UI Automation is rich: controls say a few words, prose says more.
MAX_WORDS = 5
# At most this many OCR labels join the element list.
LIMIT = 80
# Where text is the content being edited or read, not a control's label.
CONTENT_ROLES = {"Edit", "Document"}


def _center_in(inner: Rect, outer: Rect) -> bool:
    return outer.contains(inner.x + inner.width // 2, inner.y + inner.height // 2)


def _norm(text: str) -> str:
    return " ".join(text.casefold().split())


# Text block: at least this many other lines stacked over or under a label (overlapping it
# sideways, each within BLOCK_SPACING line heights of the next). Code, paragraphs, long lists.
BLOCK_NEIGHBOURS = 2
BLOCK_SPACING = 2.5


def _in_block(t: OcrText, found: list[OcrText]) -> bool:
    """`t` is part of a column of text (code, a paragraph, a list), not a lone label."""
    reach = BLOCK_SPACING * t.rect.height * 2  # the next line, or the one after it
    cy = t.rect.y + t.rect.height / 2
    left, right = t.rect.x, t.rect.x + t.rect.width
    lines = set()
    for u in found:
        if u.line == t.line and t.line >= 0:
            continue
        if u.rect.x >= right or u.rect.x + u.rect.width <= left:
            continue  # not over or under it
        if 0 < abs(u.rect.y + u.rect.height / 2 - cy) <= reach:
            lines.add(u.line if u.line >= 0 else id(u))
    return len(lines) >= BLOCK_NEIGHBOURS


def merge(found: list[OcrText], elements: list[tuple[str, str, Rect]], region: Rect) -> list[OcrText]:
    """The OCR labels worth adding to the element list. `elements` = (name, role, rect) of the
    elements already in it. Skipped: prose, text in text boxes and documents (content, not
    controls), and labels an element over them already says (UI Automation got it). When UI
    Automation is rich, OCR only fills the gaps: a label joins only where the smallest element
    under it has no name, outside blocks of text, and only if it's short. When it's thin, every
    other label counts.
    Reading order: top to bottom, left to right."""
    named = sum(1 for name, _role, rect in elements if name.strip() and rect.intersect(region))
    thin = named < THIN_UIA
    kept: list[OcrText] = []
    for t in found:
        text = t.text.strip()
        if len(text) < 2 or len(text) > MAX_LABEL or not any(ch.isalnum() for ch in text):
            continue
        if not _center_in(t.rect, region):
            continue
        n = _norm(text)
        over = sorted(
            ((name, role, rect) for name, role, rect in elements if _center_in(t.rect, rect)),
            key=lambda e: e[2].width * e[2].height,
        )
        if any(n in _norm(name) or (_norm(name) and _norm(name) in n) for name, _role, _rect in over):
            continue
        if any(role in CONTENT_ROLES for _name, role, _rect in over):
            continue  # what's being written or read (a letter in Notepad), not a control
        if not thin:
            if over and over[0][0].strip():
                continue  # the control here is already named, OCR would only misspell it
            if len(text.split()) > MAX_WORDS:
                continue
            if _in_block(t, found):
                continue  # code, a paragraph, a list: content an exposed app didn't expose
        kept.append(OcrText(text=text, rect=t.rect))
    kept.sort(key=lambda t: (t.rect.y // 8, t.rect.x))
    return kept[:LIMIT]
