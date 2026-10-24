const path = require('node:path');
const { app, BrowserWindow, ipcMain, nativeTheme } = require('electron');
const { windowPresets } = require('./windows.cjs');
const { createTray, revealPopover } = require('./tray.cjs');

const isDev = process.argv.includes('--dev');
const routeArg = process.argv.find((a) => a.startsWith('--route='));
const route = routeArg ? routeArg.split('=')[1] : 'main';
const APP_ICON = path.join(__dirname, '..', 'assets', 'icons', 'icon.ico');

/** @type {Record<string, Electron.BrowserWindow | undefined>} */
const windows = {};
let tray;
// True for a normal launch; dev:<route> scripts open a single window without tray behaviour.
let trayMode = false;
let isQuitting = false;

function loadRoute(win, name) {
  if (isDev) win.loadURL(`http://localhost:5173/#/${name}`);
  else win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'), { hash: `/${name}` });
}

function createWindow(name, { showWhenReady = true } = {}) {
  const preset = windowPresets()[name] ?? windowPresets().main;
  const win = new BrowserWindow({
    ...preset,
    show: false,
    title: 'Cue',
    icon: APP_ICON,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      preload: path.join(__dirname, 'preload.cjs'),
      // The popover is hidden most of the time; without this its renderer is throttled
      // and paints late when shown again.
      backgroundThrottling: name !== 'popover',
    },
  });

  if (name === 'overlay') win.setIgnoreMouseEvents(true);
  if (showWhenReady) win.once('ready-to-show', () => win.show());

  // Lets the renderer square off its corners while maximised.
  win.on('maximize', () => win.webContents.send('window:maximized', true));
  win.on('unmaximize', () => win.webContents.send('window:maximized', false));

  windows[name] = win;
  win.on('closed', () => {
    if (windows[name] === win) windows[name] = undefined;
  });

  loadRoute(win, name);
  return win;
}

/**
 * Cue is either in the taskbar or in the tray, never both:
 * - window open      → taskbar button, no tray icon
 * - minimise / close → window (and its taskbar button) hidden, tray icon shown
 * - tray click       → popover; popover "Open Cue" (or tray menu) → window again, tray icon removed
 */
function sendToTray({ animate = false } = {}) {
  // Tray first: it is where the window shrinks to.
  if (!tray || tray.isDestroyed()) tray = createTray({ getPopover, openMain, quit });
  const win = windows.main;
  if (!win || win.isDestroyed() || !win.isVisible()) return;
  if (!animate || win.isMinimized()) {
    win.hide();
    return;
  }
  // Mac-style collapse: the renderer scales the window into the tray icon, then replies
  // window:hide-ready (see preload.cjs). The fallback hides it even if no reply comes.
  win.__hiding = true;
  win.webContents.send('window:will-hide', trayOrigin(win));
  clearTimeout(win.__hideTimer);
  win.__hideTimer = setTimeout(() => finishHide(win), HIDE_FALLBACK_MS);
}

function finishHide(win) {
  if (!win || win.isDestroyed() || !win.__hiding) return;
  win.__hiding = false;
  clearTimeout(win.__hideTimer);
  win.hide();
}

/**
 * Where the window collapses to and grows from: the point of the window closest to the tray
 * icon, in window coordinates. Clamped inside the window because content scaled toward a
 * point outside it would be clipped at the window edge.
 */
function trayOrigin(win) {
  if (!tray || tray.isDestroyed()) return null;
  const t = tray.getBounds();
  if (!t.width) return null;
  const w = win.getBounds();
  const clamp = (v, max) => Math.round(Math.min(Math.max(v, 0), max));
  return { x: clamp(t.x + t.width / 2 - w.x, w.width), y: clamp(t.y + t.height / 2 - w.y, w.height) };
}

function removeTray() {
  // Deferred: openMain can run from the tray's own context-menu click, and destroying a
  // Tray while Windows is still handling its menu causes flicker.
  setImmediate(() => {
    if (tray && !tray.isDestroyed()) tray.destroy();
    tray = undefined;
  });
}

// Longest we wait for the renderer's first fresh paint before revealing a window anyway.
const REVEAL_FALLBACK_MS = 150;
// Longest we wait for the collapse animation (260ms in MainWindow.css) before hiding anyway.
const HIDE_FALLBACK_MS = 400;

/**
 * Shows a transparent window without flashing its stale pre-hide frame: it is shown at
 * opacity 0, the preload replies `window:painted` after the next real paint, then it is
 * revealed (see electron/preload.cjs).
 */
function showWhenPainted(win, show) {
  win.__hiding = false;
  clearTimeout(win.__hideTimer);
  win.setOpacity(0);
  show();
  // Sent after show(): a window restored from minimised only has real bounds now.
  win.webContents.send('window:will-show', trayOrigin(win));
  clearTimeout(win.__revealTimer);
  win.__revealTimer = setTimeout(() => reveal(win), REVEAL_FALLBACK_MS);
}

function reveal(win) {
  if (!win || win.isDestroyed()) return;
  clearTimeout(win.__revealTimer);
  win.setOpacity(1);
}

function getMainWindow() {
  let win = windows.main;
  if (!win || win.isDestroyed()) {
    win = createWindow('main', { showWhenReady: false });
    // First appearance goes through the same reveal as every later one (subtle zoom in).
    win.once('ready-to-show', () => showWhenPainted(win, () => win.show()));
    // Only reached if Windows minimises it (Win+Down, clicking its taskbar button).
    // Windows already animated it, so it is hidden without ours.
    // Our own – button goes straight to sendToTray and never minimises.
    win.on('minimize', () => {
      if (trayMode) sendToTray();
    });
    win.on('close', (e) => {
      if (isQuitting || !trayMode) return;
      e.preventDefault();
      sendToTray({ animate: true });
    });
    // Never shown together with the popover.
    win.on('show', () => windows.popover?.hide());
  }
  return win;
}

function openMain() {
  windows.popover?.hide();
  const win = getMainWindow();
  showWhenPainted(win, () => {
    // Minimised by Windows (not our button): restore() both un-minimises and shows it.
    if (win.isMinimized()) win.restore();
    else win.show();
  });
  win.focus();
  removeTray();
}

/** Popover lives hidden in the background so the tray click shows it instantly. */
function getPopover() {
  let win = windows.popover;
  if (!win || win.isDestroyed()) {
    win = createWindow('popover', { showWhenReady: false });
    win.on('blur', () => win.hide());
    win.on('hide', () => {
      win.__lastHiddenAt = Date.now();
    });
  }
  return win;
}

function quit() {
  isQuitting = true;
  app.quit();
}

// Custom title-bar buttons (src/components/ui/WindowControls.tsx).
ipcMain.on('window:minimize', (e) => {
  const win = BrowserWindow.fromWebContents(e.sender);
  if (!win) return;
  // The main window goes straight to the tray: hiding skips the minimise animation
  // and the taskbar button disappears at once.
  if (trayMode && win === windows.main) sendToTray({ animate: true });
  else win.minimize();
});
ipcMain.on('window:hide-ready', (e) => finishHide(BrowserWindow.fromWebContents(e.sender)));
ipcMain.on('window:painted', (e) => reveal(BrowserWindow.fromWebContents(e.sender)));
ipcMain.on('window:close', (e) => BrowserWindow.fromWebContents(e.sender)?.close());
ipcMain.on('window:toggle-maximize', (e) => {
  const win = BrowserWindow.fromWebContents(e.sender);
  if (!win) return;
  if (win.isMaximized()) win.unmaximize();
  else win.maximize();
});

// Appearance (Settings → Appearance, src/hooks/useAppTheme.ts). themeSource drives
// prefers-color-scheme in every window, so the popover follows the main window.
const THEME_SOURCES = ['system', 'light', 'dark'];
ipcMain.handle('theme:get', () => nativeTheme.themeSource);
ipcMain.on('theme:set', (_e, source) => {
  if (!THEME_SOURCES.includes(source)) return;
  nativeTheme.themeSource = source;
  // Keep the pre-paint background of opaque windows in step (avoids a light/dark flash).
  const card = nativeTheme.shouldUseDarkColors ? '#1E1E1E' : '#FFFFFF';
  windows.onboarding?.setBackgroundColor(card);
});

// Taskbar popover (src/windows/popover/Popover.tsx).
ipcMain.on('app:open-main', openMain);
ipcMain.on('popover:hide', () => windows.popover?.hide());
ipcMain.on('popover:ready', () => revealPopover(windows.popover));

app.whenReady().then(() => {
  app.setAppUserModelId('app.cue');

  if (route === 'main') {
    // Normal launch: main window in the taskbar; the tray icon appears once it's minimised.
    trayMode = true;
    getPopover();
    getMainWindow();
  } else {
    // dev:<route> scripts open a single surface on its own.
    createWindow(route);
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow(route);
  });
});

app.on('before-quit', () => {
  isQuitting = true;
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
