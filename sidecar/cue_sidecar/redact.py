"""Hide sensitive fields before anything leaves the PC.

Password fields (UIA IsPassword) and inputs labelled like card, security-code, bank or
one-time-code fields are blurred in the screenshot, and their names are dropped from the
element list.

Account details are hidden too: any element showing an email address, the name shown right
above an email address (the account header of Settings, Office, browsers), every other element
showing that name, and the picture beside them (the account photo). Those are blurred, and the
email or name in their text becomes "[private]", so "Signed in as [private]" still reads.
"""

from __future__ import annotations

import re

from PIL import Image, ImageFilter

from .protocol import Element, Rect

INPUT_ROLES = {"Edit", "ComboBox", "Spinner"}

_SENSITIVE = re.compile(
    r"card\s*(number|no\b|#)|credit\s*card|debit\s*card|\bcvv2?\b|\bcvc2?\b|\bcsc\b|security\s*code"
    r"|expir(y|ation)|\biban\b|\bbic\b|swift|account\s*number|routing\s*number|sort\s*code"
    r"|\bssn\b|social\s*security|passcode|password|one[-\s]?time\s*(code|password)|\botp\b"
    r"|verification\s*code|pin\s*(code|number)"
    # French and German labels
    r"|num[ée]ro\s*de\s*carte|cryptogramme|code\s*de\s*s[ée]curit[ée]|mot\s*de\s*passe|date\s*d.expiration"
    r"|kartennummer|pr[üu]fnummer|passwort|kennwort",
    re.IGNORECASE,
)
_PIN = re.compile(r"\bPIN\b")  # case-sensitive so "Pin to taskbar" stays readable

PAD = 6  # physical px around each field
BLUR_RADIUS = 14  # image px


def is_sensitive(el: Element) -> bool:
    if el.is_password:
        return True
    if el.role not in INPUT_ROLES:
        return False
    return bool(_SENSITIVE.search(el.name) or _PIN.search(el.name))


def sensitive_rects(elements: list[Element]) -> list[Rect]:
    return [el.rect for el in elements if is_sensitive(el)]


# --- account details ----------------------------------------------------------------------------

EMAIL = re.compile(r"[\w.+-]+@[\w-]+(?:\.[\w-]+)+")
PRIVATE = "[private]"
# OcrText: text Windows OCR read on screen (snapshot.OCR_ROLE), often the only trace of a name.
_NAME_ROLES = {"Text", "Hyperlink", "Button", "ListItem", "Group", "Custom", "OcrText"}
_PHOTO_ROLES = {"Image", "Button", "Hyperlink"}


def _email_in(el: Element) -> bool:
    return bool(EMAIL.search(el.name) or EMAIL.search(el.help))


def _just_above(name: Rect, mail: Rect) -> bool:
    """`name` is the line right above `mail`, starting at about the same left edge."""
    gap = mail.y - (name.y + name.height)
    return -4 <= gap <= max(12, mail.height) and abs(name.x - mail.x) <= 40


def account_names(elements: list[Element]) -> list[str]:
    """Names shown right above an email address: who is signed in (or who a contact is)."""
    mails = [el for el in elements if EMAIL.search(el.name)]
    names: list[str] = []
    for mail in mails:
        for el in elements:
            text = el.name.strip()
            if el is mail or el.role not in _NAME_ROLES or EMAIL.search(text) or not 3 <= len(text) <= 60:
                continue
            if _just_above(el.rect, mail.rect):
                names.append(text)
    return list(dict.fromkeys(names))


def _name_pattern(names: list[str]) -> re.Pattern[str] | None:
    if not names:
        return None
    alts = "|".join(re.escape(n) for n in sorted(names, key=len, reverse=True))
    return re.compile(rf"(?<![\w])(?:{alts})(?![\w])", re.IGNORECASE)


def mask(text: str, names: list[str]) -> str:
    """`text` with email addresses and the account names replaced by "[private]"."""
    text = EMAIL.sub(PRIVATE, text)
    pattern = _name_pattern(names)
    return pattern.sub(PRIVATE, text) if pattern else text


def is_private(el: Element, names: list[str]) -> bool:
    return mask(el.name, names) != el.name or mask(el.help, names) != el.help


def private_rects(elements: list[Element], names: list[str] | None = None) -> list[Rect]:
    """Elements showing account details, plus the picture right beside them (the photo)."""
    if names is None:
        names = account_names(elements)
    rects = [el.rect for el in elements if is_private(el, names)]
    photos = [
        el.rect
        for el in elements
        if el.role in _PHOTO_ROLES
        and not el.name.strip()
        and el.rect.width <= 200
        and el.rect.height <= 200
        and any(
            abs(el.rect.x + el.rect.width - r.x) < 60 and el.rect.y < r.y + r.height and r.y < el.rect.y + el.rect.height
            for r in rects
        )
    ]
    return rects + photos


def hidden_rects(elements: list[Element]) -> list[Rect]:
    """Everything to blur in the screenshot: sensitive fields and account details."""
    return sensitive_rects(elements) + private_rects(elements)


def scrub(elements: list[Element], names: list[str] | None = None) -> list[Element]:
    """Same elements, with the names of sensitive ones removed and account details masked.
    `names`: the account names, found on every element read (default: these elements)."""
    if names is None:
        names = account_names(elements)
    out = []
    for el in elements:
        if is_sensitive(el) and (el.name or el.help):
            el = el.model_copy(update={"name": "", "help": ""})
        elif is_private(el, names):
            el = el.model_copy(update={"name": mask(el.name, names), "help": mask(el.help, names)})
        out.append(el)
    return out


def to_image(rect: Rect, origin: Rect, scale: float, size: tuple[int, int], pad: int = PAD) -> tuple[int, int, int, int] | None:
    """Physical rect → padded box in image px (left, top, right, bottom), clipped; None if outside."""
    left = max(0, int((rect.x - pad - origin.x) * scale))
    top = max(0, int((rect.y - pad - origin.y) * scale))
    right = min(size[0], int(round((rect.x + rect.width + pad - origin.x) * scale)) + 1)
    bottom = min(size[1], int(round((rect.y + rect.height + pad - origin.y) * scale)) + 1)
    if right <= left or bottom <= top:
        return None
    return left, top, right, bottom


def apply(img: Image.Image, rects: list[Rect], origin: Rect, scale: float) -> Image.Image:
    """Blurs each rect (physical px) in an image of the display at `origin`, downscaled by `scale`."""
    if not rects:
        return img
    img = img.copy()
    for rect in rects:
        box = to_image(rect, origin, scale, img.size)
        if box is None:
            continue
        region = img.crop(box)
        # Pixelate first so a strong blur can't be undone, then smooth it.
        w, h = region.size
        small = region.resize((max(1, w // 12), max(1, h // 12)), Image.Resampling.BILINEAR)
        region = small.resize((w, h), Image.Resampling.NEAREST).filter(ImageFilter.GaussianBlur(BLUR_RADIUS))
        img.paste(region, box)
    return img
