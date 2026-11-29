"""Where common Windows settings live, with their exact labels on Windows 10 and Windows 11.

The model knows Windows Settings only roughly and mixes up the two versions ("Camera &
microphone", a brightness icon in the tray), and a guide's later steps can't be checked against
the screen. So when a question is about Windows itself, the request carries the matching rows
of this table for the user's version, and the model copies the labels from them.

Labels are English Windows 10 22H2 and Windows 11 23H2/24H2. Pure: no I/O.
"""

from __future__ import annotations

import re
from dataclasses import dataclass


@dataclass(frozen=True)
class Topic:
    name: str
    keywords: str  # regex alternatives, matched as whole words against the question
    win10: str  # path of exact labels, " > " between clicks
    win11: str
    uri: str = ""  # ms-settings: page, for reference
    note: str = ""
    # Only ever about Windows (brightness, Bluetooth). Topics that may just as well mean the app
    # in front (its text size, its dark mode, its updates) need the question to be about Windows.
    windows_only: bool = False


TOPICS: list[Topic] = [
    Topic(
        "brightness",
        r"bright\w*|luminosit\w*|dim(ming)?|helligkeit|brillo",
        "System > Display > Change brightness for the built-in display (slider); also the brightness tile in Action Center (notification icon, bottom right)",
        "System > Display > Brightness (slider); also Quick Settings (Win+A) brightness slider",
        "ms-settings:display",
        "Only built-in laptop screens have the slider. A desktop with an external monitor has none: brightness is set with the monitor's own buttons.",
        windows_only=True,
    ),
    Topic(
        "night light",
        r"night\s*light|blue\s*light|warm\w*\s+(screen|colou?rs?)|eye\s*strain|veilleuse",
        "System > Display > Night light (toggle); Night light settings for strength and schedule",
        "System > Display > Night light (toggle); click Night light for strength and schedule",
        "ms-settings:nightlight",
        windows_only=True,
    ),
    Topic(
        "resolution and scale",
        r"resolution|scal(e|ing)|zoom\s+(the\s+)?(screen|everything)|bigger\s+(screen|everything)|display\s+size|r[ée]solution",
        "System > Display > Display resolution (dropdown); Change the size of text, apps, and other items (dropdown)",
        "System > Display > Scale (dropdown); Display resolution (dropdown)",
        "ms-settings:display",
    ),
    Topic(
        "multiple displays",
        r"(second|two|2|dual|multiple|external|extend\w*|duplicate\w*)\s+(monitors?|screens?|displays?)|projector|[ée]cran\s+externe",
        "System > Display > Multiple displays (dropdown: Extend, Duplicate…); Detect",
        "System > Display > Multiple displays (expand); Win+P also switches",
        "ms-settings:display",
        windows_only=True,
    ),
    Topic(
        "sound output",
        r"sound|speakers?|headphones?|headset|audio\s+output|output\s+device|volume|son|haut-parleurs?|casque",
        "System > Sound > Choose your output device (dropdown); Master volume (slider); App volume and device preferences (per-app volume)",
        "System > Sound > Output: Choose where to play sound; Volume (slider); Volume mixer (per-app volume)",
        "ms-settings:sound",
        "Quick way: the speaker icon in the taskbar's notification area.",
    ),
    Topic(
        "microphone device",
        r"(mic|micro|microphone)\s*(input|level|volume|test|not\s+working|device)?|input\s+device|record\w*",
        "System > Sound > Input: Choose your input device (dropdown); Test your microphone",
        "System > Sound > Input: Choose a device for speaking or recording; click the microphone for its volume and Start test",
        "ms-settings:sound",
    ),
    Topic(
        "microphone privacy",
        r"(apps?|programs?).{0,30}(mic|micro|microphone)|(mic|micro|microphone).{0,30}(access|permission|privacy|block|stop|allow)",
        "Privacy > Microphone (left list, under App permissions) > Allow apps to access your microphone (toggle); per-app toggles below",
        "Privacy & security > Microphone (under App permissions) > Microphone access (toggle); Let apps access your microphone (toggle); per-app toggles below",
        "ms-settings:privacy-microphone",
        windows_only=True,
    ),
    Topic(
        "camera privacy",
        r"camera|webcam|cam[ée]ra",
        "Privacy > Camera (left list, under App permissions) > Allow apps to access your camera (toggle)",
        "Privacy & security > Camera (under App permissions) > Camera access (toggle); Let apps access your camera (toggle)",
        "ms-settings:privacy-webcam",
    ),
    Topic(
        "location",
        r"location|gps|localisation",
        "Privacy > Location (left list) > Allow access to location on this device: Change",
        "Privacy & security > Location > Location services (toggle)",
        "ms-settings:privacy-location",
    ),
    Topic(
        "default browser and apps",
        r"default\s+(browser|app\w*|program\w*|mail|email|player|pdf)|open\s+with|navigateur\s+par\s+d[ée]faut|par\s+d[ée]faut",
        "Apps > Default apps > Web browser (click the current browser, pick the new one)",
        "Apps > Default apps > click the browser in the list > Set default (button at the top)",
        "ms-settings:defaultapps",
        "Windows 11 asks per app: pick the browser in the list, then Set default.",
        windows_only=True,
    ),
    Topic(
        "uninstall apps",
        r"uninstall\w*|remove\s+(an?\s+)?(app|program|software)|d[ée]sinstall\w*",
        "Apps > Apps & features > click the app > Uninstall",
        "Apps > Installed apps > ... (the three dots beside the app) > Uninstall",
        "ms-settings:appsfeatures",
        windows_only=True,
    ),
    Topic(
        "startup apps",
        r"start\s*up|startup|(open|launch|run)\w*\s+(at|on|when)\s+(start|boot|login|log\s*in|sign)|d[ée]marrage",
        "Apps > Startup > the app's toggle",
        "Apps > Startup > the app's toggle",
        "ms-settings:startupapps",
        "Task Manager > Startup tab (Startup apps on Windows 11) does the same.",
        windows_only=True,
    ),
    Topic(
        "display language",
        r"languages?|langue|sprache|idioma|translate\s+windows",
        "Time & Language > Language > Windows display language (dropdown); Preferred languages > Add a language",
        "Time & language > Language & region > Windows display language (dropdown); Preferred languages > Add a language",
        "ms-settings:regionlanguage",
        "A new display language applies after signing out.",
    ),
    Topic(
        "keyboard layout",
        r"keyboard\s*(layout|language)?|azerty|qwerty|qwertz|input\s+(method|language)|clavier",
        "Time & Language > Language > click the language > Options > Keyboards: Add a keyboard",
        "Time & language > Language & region > ... (beside the language) > Language options > Keyboards: Add a keyboard",
        "ms-settings:regionlanguage",
        "Win+Space, or the language indicator in the taskbar, switches between installed layouts.",
    ),
    Topic(
        "date, time and time zone",
        r"date|time\s*zone|clock|wrong\s+time|heure|fuseau",
        "Time & Language > Date & time > Set time automatically (toggle); Set time zone automatically (toggle); Time zone (dropdown)",
        "Time & language > Date & time > Set time automatically (toggle); Set time zone automatically (toggle); Time zone (dropdown)",
        "ms-settings:dateandtime",
    ),
    Topic(
        "windows update",
        r"windows\s+updates?|updates?|update\s+windows|mise\s+[àa]\s+jour|mises\s+[àa]\s+jour",
        "Update & Security > Windows Update > Check for updates",
        "Windows Update (last in the left list) > Check for updates",
        "ms-settings:windowsupdate",
    ),
    Topic(
        "dark mode and colours",
        r"dark\s*(mode|theme)?|light\s*(mode|theme)|accent\s+colou?r|mode\s+sombre|th[èe]me\s+sombre|colou?rs?\s+of\s+windows",
        "Personalization > Colors > Choose your color (dropdown: Light, Dark, Custom)",
        "Personalization > Colors > Choose your mode (dropdown: Light, Dark, Custom)",
        "ms-settings:colors",
    ),
    Topic(
        "wallpaper",
        r"wall\s*paper|background|desktop\s+(picture|image|photo)|fond\s+d.[ée]cran",
        "Personalization > Background > Background (dropdown) > Browse",
        "Personalization > Background > Personalize your background (dropdown) > Browse photos",
        "ms-settings:personalization-background",
    ),
    Topic(
        "lock screen",
        r"lock\s*screen|[ée]cran\s+de\s+verrouillage",
        "Personalization > Lock screen",
        "Personalization > Lock screen",
        "ms-settings:lockscreen",
        windows_only=True,
    ),
    Topic(
        "taskbar",
        r"task\s*bar|barre\s+des\s+t[âa]ches",
        "Personalization > Taskbar (Lock the taskbar, Automatically hide the taskbar, Taskbar location on screen)",
        "Personalization > Taskbar > Taskbar behaviors (expand) > Taskbar alignment (Left, Center); Automatically hide the taskbar",
        "ms-settings:taskbar",
        windows_only=True,
    ),
    Topic(
        "wi-fi",
        r"wi-?fi|wireless|internet|network|r[ée]seau",
        "Network & Internet > Wi-Fi > Wi-Fi (toggle); Show available networks",
        "Network & internet > Wi-Fi > Wi-Fi (toggle); Show available networks",
        "ms-settings:network-wifi",
        "Quick way: the network icon in the taskbar's notification area.",
        windows_only=True,
    ),
    Topic(
        "bluetooth",
        r"blue\s*tooth|pair\w*|airpods|wireless\s+(headphones|mouse|keyboard|speaker)",
        "Devices > Bluetooth & other devices > Bluetooth (toggle); Add Bluetooth or other device",
        "Bluetooth & devices > Bluetooth (toggle); Add device",
        "ms-settings:bluetooth",
        windows_only=True,
    ),
    Topic(
        "printers",
        r"printers?|print\s+queue|scanners?|imprimante",
        "Devices > Printers & scanners > Add a printer or scanner",
        "Bluetooth & devices > Printers & scanners > Add device",
        "ms-settings:printers",
        windows_only=True,
    ),
    Topic(
        "mouse and touchpad",
        r"mouse|touch\s*pad|track\s*pad|scroll\w*\s+(speed|direction)|pointer\s+speed|souris",
        "Devices > Mouse (Choose your primary button, scroll settings); Devices > Touchpad",
        "Bluetooth & devices > Mouse (Primary mouse button, Mouse pointer speed, scrolling); Bluetooth & devices > Touchpad",
        "ms-settings:mousetouchpad",
    ),
    Topic(
        "power and sleep",
        r"sleep|power|screen\s+(turns?\s+)?off|turn\s+off\s+(the\s+)?screen|shut\s*down|veille",
        "System > Power & sleep > Screen and Sleep (dropdowns)",
        "System > Power & battery (Power on desktops) > Screen and sleep (expand; Screen, sleep, and hibernate timeouts on 24H2)",
        "ms-settings:powersleep",
        windows_only=True,
    ),
    Topic(
        "battery",
        r"battery|batterie|battery\s+saver|energy\s+saver",
        "System > Battery > Battery saver (toggle)",
        "System > Power & battery > Battery saver (Energy saver on 24H2)",
        "ms-settings:batterysaver",
        windows_only=True,
    ),
    Topic(
        "notifications and focus",
        r"notifications?|focus\s+assist|do\s+not\s+disturb|silence|interruptions?|ne\s+pas\s+d[ée]ranger",
        "System > Notifications & actions (Get notifications from apps and other senders); System > Focus assist",
        "System > Notifications (Notifications toggle; Do not disturb); System > Focus",
        "ms-settings:notifications",
    ),
    Topic(
        "storage",
        r"storage|disk\s+space|free\s+(up\s+)?space|full\s+(disk|drive)|stockage|espace\s+disque",
        "System > Storage (Storage Sense toggle; Temporary files)",
        "System > Storage (Temporary files; Cleanup recommendations; Storage Sense)",
        "ms-settings:storagesense",
    ),
    Topic(
        "clipboard",
        r"clipboard|copy\s+paste\s+history|presse-papiers?",
        "System > Clipboard > Clipboard history (toggle)",
        "System > Clipboard > Clipboard history (toggle)",
        "ms-settings:clipboard",
        "Win+V opens the history.",
    ),
    Topic(
        "about this pc",
        r"about\s+(this\s+)?pc|which\s+windows|windows\s+version|specs?|ram|processor|rename\s+(this\s+|my\s+)?(pc|computer)|pc\s+name",
        "System > About (Device specifications, Windows specifications); Rename this PC",
        "System > About (Device specifications, Windows specifications); Rename this PC",
        "ms-settings:about",
        windows_only=True,
    ),
    Topic(
        "sign-in, password and pin",
        r"password|pin|sign[-\s]?in|log\s*in|windows\s+hello|fingerprint|face\s+recognition|mot\s+de\s+passe",
        "Accounts > Sign-in options (Windows Hello PIN, Password: Change)",
        "Accounts > Sign-in options (PIN (Windows Hello), Password: Change)",
        "ms-settings:signinoptions",
    ),
    Topic(
        "other users",
        r"(add|new|another|second|create)\s+(an?\s+)?(user|account)|family|child\s+account|utilisateur",
        "Accounts > Family & other users > Add someone else to this PC",
        "Accounts > Other users (Family & other users on older builds) > Add account",
        "ms-settings:otherusers",
        windows_only=True,
    ),
    Topic(
        "text size and accessibility",
        r"text\s+(size|bigger|smaller|larger)|bigger\s+text|larger\s+text|font\s+size|accessibility|ease\s+of\s+access|taille\s+du\s+texte",
        "Ease of Access > Display > Make text bigger (slider) > Apply",
        "Accessibility > Text size > Text size (slider) > Apply",
        "ms-settings:easeofaccess-display",
    ),
    Topic(
        "mouse pointer size",
        r"(cursor|pointer)\s+(size|colou?r|bigger|larger)|bigger\s+(cursor|pointer)",
        "Ease of Access > Mouse pointer > Change pointer size (slider)",
        "Accessibility > Mouse pointer and touch > Size (slider)",
        "ms-settings:easeofaccess-mousepointer",
        windows_only=True,
    ),
    Topic(
        "reset or recovery",
        r"reset\s+(this\s+|my\s+)?(pc|computer|windows)|factory\s+reset|recovery|reinstall\s+windows|r[ée]initialiser",
        "Update & Security > Recovery > Reset this PC: Get started",
        "System > Recovery > Reset this PC: Reset PC",
        "ms-settings:recovery",
        windows_only=True,
    ),
    Topic(
        "virus protection",
        r"virus|antivirus|defender|malware|windows\s+security|firewall|pare-feu",
        "Update & Security > Windows Security > Open Windows Security",
        "Privacy & security > Windows Security > Open Windows Security",
        "ms-settings:windowsdefender",
        windows_only=True,
    ),
    Topic(
        "hotspot and vpn",
        r"hot\s*spot|tether\w*|share\s+(my\s+)?(internet|connection)|vpn",
        "Network & Internet > Mobile hotspot; Network & Internet > VPN",
        "Network & internet > Mobile hotspot; Network & internet > VPN",
        "ms-settings:network-mobilehotspot",
        windows_only=True,
    ),
    Topic(
        "screenshots",
        r"screen\s*shots?|snip\w*|capture\s+(the\s+|my\s+)?screen|print\s+screen|capture\s+d.[ée]cran",
        "Win+Shift+S (Snip & Sketch); Print Screen copies the whole screen",
        "Win+Shift+S (Snipping Tool); Print Screen opens the Snipping Tool too",
        "",
        "A keyboard shortcut, not a Settings page: answer with kind \"info\" unless the user wants the Snipping Tool's settings.",
    ),
]

OPEN_SETTINGS = {
    "10": "Open Settings: Start (taskbar, bottom left) > Settings (the gear, left edge of the Start menu); or Win+I.",
    "11": "Open Settings: Start (taskbar) > Settings (pinned app); or right-click Start > Settings; or Win+I.",
}
# What Settings shows when it opens, for answers that start inside it.
SETTINGS_HOME = {
    "10": "Windows 10 Settings opens on a home page of category tiles (System, Devices, Phone, Network & "
    "Internet, Personalization, Apps, Accounts, Time & Language, Gaming, Ease of Access, Search, Privacy, "
    "Update & Security); inside a category, its pages are in the left list. The tile named Search is a "
    "category (settings for Windows Search), not a search box; the search box is \"Find a setting\".",
    "11": "Windows 11 Settings shows the categories in its left list (System, Bluetooth & devices, Network & "
    "internet, Personalization, Apps, Accounts, Time & language, Gaming, Accessibility, Privacy & security, "
    "Windows Update); a category's pages are in the main area. The search box is \"Find a setting\".",
}

MAX_TOPICS = 3

_COMPILED = [(t, re.compile(rf"(?<![\w])(?:{t.keywords})(?![\w])", re.IGNORECASE)) for t in TOPICS]
# The question is about Windows itself, not the app in front.
_ABOUT_WINDOWS = re.compile(r"(?<![\w])(windows|win\s*1[01]|pc|computer|laptop|system|desktop|ordinateur|syst[èe]me)(?![\w])", re.IGNORECASE)
# Apps on screen where any settings question is about Windows.
WINDOWS_APPS = {"settings", "desktop", "taskbar", "file explorer", "start", "search"}


def windows_version(build_or_version: str | None) -> str | None:
    """"11", "10" or None from what the client sent: "11", "10", or an OS build like "10.0.22631"."""
    if not build_or_version:
        return None
    v = build_or_version.strip()
    if v in ("10", "11"):
        return v
    m = re.fullmatch(r"10\.0\.(\d+)(?:\.\d+)?", v)
    if m:
        return "11" if int(m.group(1)) >= 22000 else "10"
    return None


def about_windows(question: str, app_name: str | None) -> bool:
    """True when the question names Windows or the PC, or nothing but Windows is on screen."""
    return bool(_ABOUT_WINDOWS.search(question)) or not app_name or app_name.casefold() in WINDOWS_APPS


def matching(question: str, app_name: str | None = None) -> list[Topic]:
    """The topics the question mentions, most specific (longest keyword hit) first, at most
    MAX_TOPICS. Topics that may mean the app in front count only when the question is about
    Windows (`about_windows`)."""
    windows = about_windows(question, app_name)
    hits: list[tuple[int, int, Topic]] = []
    for order, (topic, rx) in enumerate(_COMPILED):
        if not (topic.windows_only or windows):
            continue
        found = [m.group(0) for m in rx.finditer(question)]
        if found:
            hits.append((-max(len(f) for f in found), order, topic))
    hits.sort(key=lambda h: (h[0], h[1]))
    return [t for _len, _order, t in hits[:MAX_TOPICS]]


def labels(path: str) -> list[str]:
    """"System > Display > Brightness (slider); also …" → ["System", "Display", "Brightness"]."""
    first = path.split(";")[0]
    return [re.sub(r"\s*\(.*?\)\s*", " ", part).strip() for part in first.split(" > ") if part.strip()]


def reference(
    question: str,
    version: str | None,
    start_id: str | None = None,
    settings_open: bool = False,
    app_name: str | None = None,
) -> str | None:
    """The Settings reference for this question, or None when it isn't about Windows settings.
    `start_id`: the taskbar's Start button in the element list; `settings_open`: Settings is the
    app on screen. Both shape the ready-made steps that end the block."""
    topics = matching(question, app_name)
    if not topics:
        return None
    versions = [version] if version in ("10", "11") else ["10", "11"]
    which = f"Windows {version}" if len(versions) == 1 else "Windows 10 and 11 (version unknown)"
    lines = [f"Windows Settings reference for {which}, exact English labels (use only the rows that fit the question):"]
    for v in versions:
        lines.append(SETTINGS_HOME[v] if settings_open else OPEN_SETTINGS[v])
    lines += _rows(topics, versions)
    # Ready-made steps for the best match, so the model only has to check them against the screen.
    top = topics[0]
    if top.uri and len(versions) == 1:
        path = labels(top.win10 if versions[0] == "10" else top.win11)
        if settings_open:
            plan = path
            how = "Settings is open: start from what it shows now; skip steps already done on screen"
        else:
            plan = ["Start", "Settings", *path]
            how = "Settings isn't open" + (f"; Start is element_id {start_id}" if start_id else "")
        steps = " | ".join(f"{i}. {label}" for i, label in enumerate(plan, start=1))
        lines.append(
            f"If the question means {top.name}, answer kind \"point\" with these steps, one click each, "
            f"labels word for word, and the first step's target ({how}): {steps}. "
            "Win+I may go in the top-level say, never instead of the steps."
        )
    return "\n".join(lines)


def _rows(topics: list[Topic], versions: list[str]) -> list[str]:
    lines = []
    for t in topics:
        for v in versions:
            path = t.win10 if v == "10" else t.win11
            prefix = f"- {t.name}" + ("" if len(versions) == 1 else f" (Windows {v})")
            # Topics without a Settings page (a shortcut) are given as they are.
            lines.append(f"{prefix}: Settings > {path}" if t.uri else f"{prefix}: {path}")
        if t.note:
            lines.append(f"  Note: {t.note}")
    return lines
