// Every ipcMain handler lives here. The renderer reaches them only through preload.cjs.
// main.cjs passes in the window-level actions it owns (tray switching, showing windows).
const { app, BrowserWindow, ipcMain, shell } = require('electron');
const store = require('./store.cjs');
const overlay = require('./overlay.cjs');
const audio = require('./audio.cjs');
const updater = require('./updater.cjs');

/** Sends to every open window. */
function broadcast(channel, payload) {
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed()) win.webContents.send(channel, payload);
  }
}

/**
 * @param {{
 *   windows: Record<string, Electron.BrowserWindow | undefined>,
 *   isTrayMode: () => boolean,
 *   sendToTray: (o?: { animate?: boolean }) => void,
 *   finishHide: (win: Electron.BrowserWindow | null) => void,
 *   reveal: (win: Electron.BrowserWindow | null) => void,
 *   openMain: () => void,
 *   revealPopover: (win: Electron.BrowserWindow | undefined) => void,
 *   pause: { get: () => boolean, set: (v: boolean) => void },
 *   cursor: ReturnType<import('./state.cjs')['createCursorMachine']>,
 *   pipeline: ReturnType<import('./pipeline.cjs')['createPipeline']>,
 *   guide: ReturnType<import('./guide.cjs')['createGuide']>,
 *   finishOnboarding: () => void,
 * }} ctx
 */
function registerIpc(ctx) {
  const { windows } = ctx;
  const fromEvent = (e) => BrowserWindow.fromWebContents(e.sender);

  // Custom title-bar buttons (src/components/ui/WindowControls.tsx).
  ipcMain.on('window:minimize', (e) => {
    const win = fromEvent(e);
    if (!win) return;
    // The main window goes straight to the tray: hiding skips the minimise animation
    // and the taskbar button disappears at once.
    if (ctx.isTrayMode() && win === windows.main) ctx.sendToTray({ animate: true });
    else win.minimize();
  });
  ipcMain.on('window:hide-ready', (e) => ctx.finishHide(fromEvent(e)));
  ipcMain.on('window:painted', (e) => ctx.reveal(fromEvent(e)));
  ipcMain.on('window:close', (e) => fromEvent(e)?.close());
  ipcMain.on('window:toggle-maximize', (e) => {
    const win = fromEvent(e);
    if (!win) return;
    if (win.isMaximized()) win.unmaximize();
    else win.maximize();
  });

  // Appearance (src/hooks/useAppTheme.ts). Stored with the other settings; main.cjs applies
  // it to nativeTheme.themeSource, which drives prefers-color-scheme in every window.
  ipcMain.handle('theme:get', () => store.settings.get().theme);
  ipcMain.on('theme:set', (_e, source) => store.settings.set({ theme: source }));

  // Settings page (src/hooks/useSettings.ts).
  ipcMain.handle('settings:get', () => store.settings.get());
  ipcMain.handle('settings:set', (_e, patch) => store.settings.set(patch));
  store.settings.onChange((s) => broadcast('settings:changed', s));

  // History page, popover recents.
  ipcMain.handle('history:list', () => store.history.list());
  ipcMain.on('history:clear', () => store.history.clear());
  store.history.onChange((h) => broadcast('history:changed', h));

  ipcMain.handle('app:version', () => app.getVersion());

  // Settings → About → Updates.
  ipcMain.handle('updates:status', () => updater.getStatus());
  ipcMain.on('updates:check', () => updater.check());
  ipcMain.on('updates:install', () => updater.install());

  // Pause (popover footer, tray menu). The flag itself lives in main.cjs.
  ipcMain.handle('app:get-paused', () => ctx.pause.get());
  ipcMain.on('app:set-paused', (_e, paused) => ctx.pause.set(Boolean(paused)));

  // Cursor overlays (src/windows/overlay/CursorOverlay.tsx).
  ipcMain.handle('cursor:get', () => ctx.cursor.get());
  ipcMain.on('overlay:hit-rect', (e, r) => {
    const ok = r && ['x', 'y', 'width', 'height'].every((k) => Number.isFinite(r[k]));
    overlay.setHitRect(fromEvent(e), ok ? { x: r.x, y: r.y, width: r.width, height: r.height } : null);
  });
  ipcMain.handle('overlay:get-init', (e) => overlay.initFor(fromEvent(e)));
  ipcMain.on('overlay:capture-ready', (e) => overlay.captureReady(e.sender.id));
  ipcMain.on('guide:action', (_e, kind) => {
    if (['next', 'stop', 'confirm'].includes(kind)) ctx.guide.action(kind);
  });

  // Chat (main window composer, popover ask box). Updates come back on chat:changed.
  ipcMain.handle('chat:get', () => ctx.pipeline.getChat());
  ipcMain.on('chat:ask', (_e, question) => {
    if (typeof question !== 'string' || !question.trim()) return;
    // Asked from the popover: get it out of the way of the screen Cue is about to read.
    windows.popover?.hide();
    ctx.pipeline.ask(question.slice(0, 2000));
  });
  ipcMain.on('chat:talk', () => {
    if (ctx.cursor.get().state === 'listening') ctx.pipeline.talkUp();
    else ctx.pipeline.talkDown();
  });
  ipcMain.on('chat:new', () => ctx.pipeline.newChat());
  ipcMain.on('chat:open', (_e, chatId) => typeof chatId === 'string' && ctx.pipeline.openChat(chatId));
  ipcMain.on('chat:replay', () => ctx.pipeline.replay());

  // Saved guides (Guides page).
  ipcMain.handle('guides:list', () => store.guides.list());
  ipcMain.on('guides:run', (_e, id) => {
    if (typeof id !== 'string') return;
    windows.main?.minimize();
    ctx.guide.runSaved(id);
  });
  ipcMain.on('guides:remove', (_e, id) => typeof id === 'string' && store.guides.remove(id));
  store.guides.onChange((g) => broadcast('guides:changed', g));

  // Onboarding (src/windows/onboarding). Screen access needs no Windows permission for a
  // desktop app, so only the mic is tested; the screen row records consent.
  ipcMain.handle('onboarding:test-mic', () => audio.testMic());
  ipcMain.on('onboarding:open-mic-settings', () => shell.openExternal('ms-settings:privacy-microphone'));
  ipcMain.on('onboarding:done', () => ctx.finishOnboarding());

  // Taskbar popover (src/windows/popover/Popover.tsx).
  ipcMain.on('app:open-main', ctx.openMain);
  ipcMain.on('popover:hide', () => windows.popover?.hide());
  ipcMain.on('popover:ready', () => ctx.revealPopover(windows.popover));
}

module.exports = { registerIpc, broadcast };
