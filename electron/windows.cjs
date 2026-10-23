// Window presets, one per renderer route (see src/App.tsx).
// Sizes come from the design; behaviour (tray, hotkey, positioning) is not wired yet.
const { screen } = require('electron');

function windowPresets() {
  const { width, height } = screen.getPrimaryDisplay().workAreaSize;
  return {
    main: { width: 1120, height: 680, minWidth: 760, minHeight: 520, frame: false, backgroundColor: '#F5F5F7' },
    gallery: { width: 1200, height: 900, backgroundColor: '#F5F5F7' },
    popover: { width: 344, height: 300, frame: false, transparent: true, resizable: false, alwaysOnTop: true, skipTaskbar: true },
    onboarding: { width: 360, height: 480, frame: false, resizable: false, backgroundColor: '#FFFFFF' },
    overlay: { width, height, x: 0, y: 0, frame: false, transparent: true, alwaysOnTop: true, skipTaskbar: true, focusable: false, hasShadow: false },
  };
}

module.exports = { windowPresets };
