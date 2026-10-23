// Window presets, one per renderer route (see src/App.tsx).
// Sizes come from the design; behaviour (tray, hotkey, positioning) is not wired yet.
const { screen, nativeTheme } = require('electron');

function windowPresets() {
  const { width, height } = screen.getPrimaryDisplay().workAreaSize;
  const dark = nativeTheme.shouldUseDarkColors;
  const bg = dark ? '#161617' : '#F5F5F7';
  const card = dark ? '#1E1E1E' : '#FFFFFF';
  return {
    // Transparent so the renderer can draw rounded corners (Windows 10 has no native rounding for frameless windows).
    main: { width: 1120, height: 680, minWidth: 760, minHeight: 520, frame: false, transparent: true, backgroundColor: '#00000000' },
    gallery: { width: 1200, height: 900, backgroundColor: bg },
    popover: { width: 344, height: 300, frame: false, transparent: true, resizable: false, alwaysOnTop: true, skipTaskbar: true },
    onboarding: { width: 360, height: 480, frame: false, resizable: false, backgroundColor: card },
    overlay: { width, height, x: 0, y: 0, frame: false, transparent: true, alwaysOnTop: true, skipTaskbar: true, focusable: false, hasShadow: false },
  };
}

module.exports = { windowPresets };
