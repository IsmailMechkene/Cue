// Auto-update from GitHub Releases (electron-updater, configured by "build.publish" in
// package.json). Packaged builds only: checks at launch and every 6 hours, downloads in the
// background, installs on quit or on "Restart to update" in Settings.
const { app } = require('electron');

const CHECK_EVERY_MS = 6 * 60 * 60 * 1000;

/** @typedef {import('../src/types').UpdateStatus} UpdateStatus */

/** @type {UpdateStatus} */
let status = { state: app.isPackaged ? 'idle' : 'unsupported' };
let onStatus = () => {};
let autoUpdater = null;

function set(next) {
  status = { ...status, ...next };
  onStatus(status);
}

/** @param {(s: UpdateStatus) => void} listener */
function setupUpdater(listener) {
  onStatus = listener;
  if (!app.isPackaged) return;
  try {
    ({ autoUpdater } = require('electron-updater'));
  } catch (err) {
    console.warn('[updater] electron-updater missing:', err.message);
    set({ state: 'unsupported' });
    return;
  }
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.logger = null;

  autoUpdater.on('checking-for-update', () => set({ state: 'checking' }));
  autoUpdater.on('update-not-available', () => set({ state: 'none', checkedAt: Date.now() }));
  autoUpdater.on('update-available', (info) => set({ state: 'downloading', version: info.version, checkedAt: Date.now() }));
  autoUpdater.on('download-progress', (p) => set({ state: 'downloading', percent: Math.round(p.percent) }));
  autoUpdater.on('update-downloaded', (info) => set({ state: 'ready', version: info.version }));
  autoUpdater.on('error', (err) => {
    console.warn('[updater]', err?.message ?? err);
    set({ state: 'error', checkedAt: Date.now() });
  });

  check();
  setInterval(check, CHECK_EVERY_MS).unref?.();
}

function check() {
  if (!autoUpdater || status.state === 'checking' || status.state === 'downloading' || status.state === 'ready') return;
  autoUpdater.checkForUpdates().catch(() => {});
}

module.exports = {
  setupUpdater,
  check,
  getStatus: () => status,
  /** Quits and installs a downloaded update. */
  install() {
    if (autoUpdater && status.state === 'ready') autoUpdater.quitAndInstall();
  },
};
