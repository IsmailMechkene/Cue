const path = require('node:path');
const { app, BrowserWindow } = require('electron');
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
    webPreferences: { contextIsolation: true, nodeIntegration: false },
  });

  if (name === 'overlay') win.setIgnoreMouseEvents(true);
  win.once('ready-to-show', () => win.show());

  if (isDev) win.loadURL(`http://localhost:5173/#/${name}`);
  else win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'), { hash: `/${name}` });

  return win;
}

app.whenReady().then(() => {
  createWindow(route);
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow(route);
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
