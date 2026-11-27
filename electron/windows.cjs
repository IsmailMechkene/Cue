// Window presets, one per renderer route (see src/App.tsx), and the one function that
// builds a BrowserWindow for a route.
const path = require('node:path');
const { BrowserWindow, screen, nativeTheme } = require('electron');

const isDev = process.argv.includes('--dev');
const APP_ICON = path.join(__dirname, '..', 'assets', 'icons', 'icon.ico');

function windowPresets() {
  const { width, height } = screen.getPrimaryDisplay().workAreaSize;
  const dark = nativeTheme.shouldUseDarkColors;
  const bg = dark ? '#161617' : '#F5F5F7';
  const card = dark ? '#1E1E1E' : '#FFFFFF';
  return {
    // Transparent so the renderer can draw rounded corners (Windows 10 has no native rounding for frameless windows).
    main: { width: 1120, height: 680, minWidth: 760, minHeight: 520, frame: false, transparent: true, backgroundColor: '#00000000' },
    gallery: { width: 1200, height: 900, backgroundColor: bg },
    onboarding: { width: 360, height: 480, frame: false, resizable: false, backgroundColor: card },
    // Per-display bounds are set by overlay.cjs.
    overlay: { width, height, x: 0, y: 0, frame: false, transparent: true, alwaysOnTop: true, skipTaskbar: true, focusable: false, hasShadow: false, resizable: false, movable: false, minimizable: false, maximizable: false, fullscreenable: false },
    // Top-centre island (electron/island.cjs sets its bounds). Click-through and never focused
    // except while its panel is pinned.
    island: { width: 880, height: 560, frame: false, transparent: true, alwaysOnTop: true, skipTaskbar: true, focusable: false, hasShadow: false, resizable: false, movable: false, minimizable: false, maximizable: false, fullscreenable: false },
    // Never shown: hosts mic capture and speech synthesis (src/windows/audio).
    audio: { width: 200, height: 100, show: false, skipTaskbar: true, focusable: false },
  };
}

function loadRoute(win, name) {
  if (isDev) win.loadURL(`http://localhost:5173/#/${name}`);
  else win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'), { hash: `/${name}` });
}

/**
 * Creates a hidden window for `name` with its preset (plus `overrides`) and loads its route.
 * @param {string} name
 * @param {Electron.BrowserWindowConstructorOptions} [overrides]
 */
function buildWindow(name, overrides = {}) {
  const preset = windowPresets()[name] ?? windowPresets().main;
  const win = new BrowserWindow({
    ...preset,
    ...overrides,
    show: false,
    title: 'Cue',
    icon: APP_ICON,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      preload: path.join(__dirname, 'preload.cjs'),
      // Windows that are hidden or idle most of the time still have to react at once: the island
      // opens on hover, the audio window records and speaks while hidden.
      backgroundThrottling: !['audio', 'overlay', 'island'].includes(name),
    },
  });
  loadRoute(win, name);
  return win;
}

module.exports = { buildWindow };
