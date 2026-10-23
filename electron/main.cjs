const path = require('node:path');
const { app, BrowserWindow, ipcMain } = require('electron');
const { windowPresets } = require('./windows.cjs');

const isDev = process.argv.includes('--dev');
const routeArg = process.argv.find((a) => a.startsWith('--route='));
const route = routeArg ? routeArg.split('=')[1] : 'main';

function createWindow(name) {
  const preset = windowPresets()[name] ?? windowPresets().main;
  const win = new BrowserWindow({
    ...preset,
    show: false,
    title: 'Cue',
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      preload: path.join(__dirname, 'preload.cjs'),
    },
  });

  if (name === 'overlay') win.setIgnoreMouseEvents(true);
  win.once('ready-to-show', () => win.show());

  // Lets the renderer square off its corners while maximised.
  win.on('maximize', () => win.webContents.send('window:maximized', true));
  win.on('unmaximize', () => win.webContents.send('window:maximized', false));

  if (isDev) win.loadURL(`http://localhost:5173/#/${name}`);
  else win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'), { hash: `/${name}` });

  return win;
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

app.whenReady().then(() => {
  createWindow(route);
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow(route);
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
