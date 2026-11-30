// Every ipcMain handler lives here. The renderer reaches them only through preload.cjs.
// main.cjs passes in the window-level actions it owns (tray switching, showing windows).
const { app, BrowserWindow, ipcMain, shell } = require('electron');
const store = require('./store.cjs');
const overlay = require('./overlay.cjs');
const island = require('./island.cjs');
const audio = require('./audio.cjs');
const updater = require('./updater.cjs');
const api = require('./api.cjs');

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
  ipcMain.on('window:frame-confirmed', (e) => ctx.presented(fromEvent(e)));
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
  // Natural voices for the Voice picker; none when the server is off or has no TTS key.
  ipcMain.handle('settings:voices', () => api.voices().catch(() => ({ voices: [], default: '' })));
  ipcMain.on('settings:preview-voice', (_e, voice) => {
    if (typeof voice === 'string' && voice.length < 200) audio.preview(voice);
  });

  // History page and the island's History tab.
  ipcMain.handle('history:list', () => store.history.list());
  ipcMain.on('history:clear', () => store.history.clear());
  store.history.onChange((h) => broadcast('history:changed', h));

  ipcMain.handle('app:version', () => app.getVersion());

  // Settings → About → Updates.
  ipcMain.handle('updates:status', () => updater.getStatus());
  ipcMain.on('updates:check', () => updater.check());
  ipcMain.on('updates:install', () => updater.install());

  // Pause (island, sidebar, tray menu). The flag itself lives in main.cjs.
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

  // Chat (main window composer, island Ask tab). Updates come back on chat:changed.
  ipcMain.handle('chat:get', () => ctx.pipeline.getChat());
  ipcMain.on('chat:ask', (_e, question) => {
    if (typeof question !== 'string' || !question.trim()) return;
    // Asked from the island: get it out of the way of the screen Cue is about to read.
    island.dismiss();
    ctx.pipeline.ask(question.slice(0, 2000));
  });
  ipcMain.on('chat:talk', () => {
    if (ctx.cursor.get().state === 'listening') ctx.pipeline.talkUp();
    else ctx.pipeline.talkDown();
  });
  ipcMain.on('chat:new', () => ctx.pipeline.newChat());
  ipcMain.on('chat:open', (_e, chatId) => typeof chatId === 'string' && ctx.pipeline.openChat(chatId));
  ipcMain.on('chat:replay', () => ctx.pipeline.replay());

  // Onboarding (src/windows/onboarding). Screen access needs no Windows permission for a
  // desktop app, so only the mic is tested; the screen row records consent.
  ipcMain.handle('onboarding:test-mic', () => audio.testMic());
  ipcMain.on('onboarding:open-mic-settings', () => shell.openExternal('ms-settings:privacy-microphone'));
  ipcMain.on('onboarding:done', () => ctx.finishOnboarding());
  // Cue reads each first-run step aloud. Hushing only stops the narration: once the user is
  // asking a real question (Try it), the voice belongs to the answer.
  ipcMain.on('onboarding:narrate', (_e, text) => {
    if (typeof text === 'string' && text.length < 400 && ctx.cursor.get().state === 'idle') audio.speak(text, { tryNatural: true });
  });
  ipcMain.on('onboarding:hush', () => {
    if (ctx.cursor.get().state === 'idle') audio.cancelSpeech();
  });

  // Top-centre island (src/windows/island, electron/island.cjs).
  ipcMain.handle('island:get-model', () => island.getModel());
  ipcMain.on('island:rects', (e, r) => {
    if (!island.isIsland(fromEvent(e))) return;
    const ok = (x) => x && ['x', 'y', 'width', 'height'].every((k) => Number.isFinite(x[k]));
    const clean = (x) => ({ x: x.x, y: x.y, width: x.width, height: x.height });
    island.setRects({
      hover: ok(r?.hover) ? clean(r.hover) : null,
      hit: Array.isArray(r?.hit) ? r.hit.filter(ok).map(clean) : [],
    });
  });
  ipcMain.on('island:pin', (e) => island.isIsland(fromEvent(e)) && island.pin());
  ipcMain.on('island:dismiss', (e) => island.isIsland(fromEvent(e)) && island.dismiss());
  ipcMain.on('island:painted', (e) => island.isIsland(fromEvent(e)) && island.reveal());

  ipcMain.on('app:open-main', ctx.openMain);
}

module.exports = { registerIpc, broadcast };
