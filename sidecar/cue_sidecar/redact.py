"""Hide sensitive fields before anything leaves the PC.

Password fields (UIA IsPassword) and inputs labelled like card, security-code, bank or
one-time-code fields are blurred in the screenshot, and their names are dropped from the
element list.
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


def scrub(elements: list[Element]) -> list[Element]:
    """Same elements, with the names of sensitive ones removed."""
    return [el.model_copy(update={"name": "", "help": ""}) if is_sensitive(el) and (el.name or el.help) else el for el in elements]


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
