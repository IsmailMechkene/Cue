// System tray icon. Left click opens the island panel (electron/island.cjs).
const path = require('node:path');
const { Tray, Menu, nativeImage } = require('electron');

const ICONS = path.join(__dirname, '..', 'assets', 'icons');
// Fixed identity for the tray icon. The icon is destroyed and recreated each time Cue moves
// between taskbar and tray; with a stable GUID Windows treats it as the same icon and keeps
// it where the user put it (visible vs. the ^ overflow).
const TRAY_GUID = '8f2a4c6e-3b1d-4e7a-9c5f-2d6b8a0e1f37';

/**
 * Creates the tray icon. It only exists while the main window is minimised/closed to the tray
 * (main.cjs creates and destroys it).
 * Left click: `onClick` (main.cjs opens the island panel, pinned). Right click: Open Cue, Pause/Resume, Quit.
 * @param {{
 *   onClick: () => void,
 *   openMain: () => void,
 *   quit: () => void,
 *   pause: { get: () => boolean, set: (v: boolean) => void },
 * }} actions
 */
function createTray({ onClick, openMain, quit, pause }) {
  const tray = new Tray(nativeImage.createFromPath(path.join(ICONS, 'tray.png')), TRAY_GUID);
  tray.setToolTip('Cue');

  // Built on each right-click so the Pause checkbox always matches the shared flag
  // (it can also change from the island).
  const buildMenu = () =>
    Menu.buildFromTemplate([
      { label: 'Open Cue', click: openMain },
      { label: 'Pause Cue', type: 'checkbox', checked: pause.get(), click: (item) => pause.set(item.checked) },
      { type: 'separator' },
      { label: 'Quit Cue', click: quit },
    ]);

  tray.on('click', onClick);
  tray.on('right-click', () => tray.popUpContextMenu(buildMenu()));

  return tray;
}

module.exports = { createTray };
