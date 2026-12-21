# PyInstaller: one-file sidecar.exe in sidecar/dist, which electron-builder copies into resources/.
# Build: cd sidecar && .venv/Scripts/pyinstaller sidecar.spec --noconfirm
#
# Console subsystem on purpose: a windowed build gets no stdin/stdout, and the protocol runs over
# them. Electron spawns it with windowsHide, so no console window ever shows.
from PyInstaller.utils.hooks import collect_submodules

# Make sure the UI Automation wrappers exist so they're bundled, not generated on first run.
import comtypes.client

comtypes.client.GetModule("UIAutomationCore.dll")

a = Analysis(
    ["entry.py"],
    pathex=["."],
    hiddenimports=[
        *collect_submodules("comtypes.gen"),
        # Windows OCR (ocr.py imports these lazily, so PyInstaller can't see them).
        *collect_submodules("winrt"),
        "pynput.keyboard._win32",
        "pynput.mouse._win32",
    ],
    excludes=["tkinter", "unittest", "pydoc", "pytest"],
    noarchive=False,
)
pyz = PYZ(a.pure)
exe = EXE(
    pyz,
    a.scripts,
    a.binaries,
    a.datas,
    [],
    name="sidecar",
    console=True,
    upx=False,
    icon="../assets/icons/icon.ico",
)
