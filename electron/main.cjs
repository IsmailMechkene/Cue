const path = require('node:path');
const { app, BrowserWindow, ipcMain } = require('electron');
const { windowPresets } = require('./windows.cjs');
const { createTray, revealPopover } = require('./tray.cjs');

const isDev = process.argv.includes('--dev');
const routeArg = process.argv.find((a) => a.startsWith('--route='));
const route = routeArg ? routeArg.split('=')[1] : 'main';
const APP_ICON = path.join(__dirname, '..', 'assets', 'icons', 'icon.ico');

/** @type {Record<string, Electron.BrowserWindow | undefined>} */
const windows = {};
let tray;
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
 * Main window. With the tray running it never leaves the app:
 * - minimise hides it, which also removes its taskbar button (minimise to tray)
 * - close hides it the same way; quit from the tray menu
 * Bring it back with openMain() (tray click, tray menu, popover "Open Cue").
 */
function getMainWindow() {
  let win = windows.main;
  if (!win || win.isDestroyed()) {
    win = createWindow('main');
    win.on('minimize', () => {
      if (tray) win.hide();
    });
    // Never shown together with the popover.
    win.on('show', () => windows.popover?.hide());
    win.on('close', (e) => {
      if (isQuitting || !tray) return;
      e.preventDefault();
      win.hide();
    });
  }
  return win;
}

function openMain() {
  windows.popover?.hide();
  const win = getMainWindow();
  // A window minimised to the tray is hidden *and* still minimised: restore, then show.
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
}

/** Popover lives hidden in the background so the tray click shows it instantly. */
function getPopover() {
  let win = windows.popover;
  if (!win || win.isDestroyed()) {
    win = createWindow('popover', { showWhenReady: false });
    win.on('blur', () => win.hide());
    // Never shown together with the main window: opening the popover sends the window to the tray.
    win.on('show', () => {
      const main = windows.main;
      if (main && !main.isDestroyed() && main.isVisible()) main.hide();
    });
  }
  return win;
}

function quit() {
  isQuitting = true;
  app.quit();
}

// Custom title-bar buttons (src/components/ui/WindowControls.tsx).
ipcMain.on('window:minimize', (e) => BrowserWindow.fromWebContents(e.sender)?.minimize());
ipcMain.on('window:close', (e) => BrowserWindow.fromWebContents(e.sender)?.close());
ipcMain.on('window:toggle-maximize', (e) => {
  const win = BrowserWindow.fromWebContents(e.sender);
  if (!win) return;
  if (win.isMaximized()) win.unmaximize();
  else win.maximize();
});

// Taskbar popover (src/windows/popover/Popover.tsx).
ipcMain.on('app:open-main', openMain);
ipcMain.on('popover:hide', () => windows.popover?.hide());
ipcMain.on('popover:ready', () => revealPopover(windows.popover));

app.whenReady().then(() => {
  app.setAppUserModelId('app.cue');

  if (route === 'main') {
    // Normal launch: tray icon + popover + main window.
    getPopover();
    tray = createTray({ getPopover, openMain, quit });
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
