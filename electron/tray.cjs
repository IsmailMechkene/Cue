// System tray icon + the taskbar popover window anchored to it.
const path = require('node:path');
const { Tray, Menu, nativeImage, screen } = require('electron');

const ICONS = path.join(__dirname, '..', 'assets', 'icons');
// Fixed identity for the tray icon. The icon is destroyed and recreated each time Cue moves
// between taskbar and tray; with a stable GUID Windows treats it as the same icon and keeps
// it where the user put it (visible vs. the ^ overflow).
const TRAY_GUID = '8f2a4c6e-3b1d-4e7a-9c5f-2d6b8a0e1f37';
// Gap between the popover window edge and the taskbar. The window itself already has
// 12px of transparent padding around the card (see .popover-window), so this stays 0.
const EDGE_GAP = 0;

/**
 * Places `win` next to the tray icon, on whichever screen edge the taskbar uses,
 * clamped to the display's work area.
 */
function positionNearTray(win, trayBounds) {
  const display = screen.getDisplayMatching(trayBounds);
  const area = display.workArea;
  const full = display.bounds;
  const { width, height } = win.getBounds();
  const clamp = (v, min, max) => Math.min(Math.max(v, min), max);
  const centreX = trayBounds.x + trayBounds.width / 2;
  const centreY = trayBounds.y + trayBounds.height / 2;

  let x;
  let y;
  if (area.y > full.y) {
    // Taskbar on top
    x = centreX - width / 2;
    y = area.y + EDGE_GAP;
  } else if (area.x > full.x) {
    // Taskbar on the left
    x = area.x + EDGE_GAP;
    y = centreY - height / 2;
  } else if (area.width < full.width) {
    // Taskbar on the right
    x = area.x + area.width - width - EDGE_GAP;
    y = centreY - height / 2;
  } else {
    // Taskbar at the bottom (Windows default)
    x = centreX - width / 2;
    y = area.y + area.height - height - EDGE_GAP;
  }

  win.setPosition(
    Math.round(clamp(x, area.x, area.x + area.width - width)),
    Math.round(clamp(y, area.y, area.y + area.height - height)),
  );
}

// Longest we wait for the renderer's "ready" before revealing the popover anyway.
const REVEAL_FALLBACK_MS = 150;

/**
 * Shows the popover without flicker. A re-shown transparent window first displays the
 * frame it had when it was hidden, so the window stays fully transparent until the
 * renderer has restarted its enter animation and painted (it then sends popover:ready,
 * handled in main.cjs, which calls revealPopover).
 */
function showPopover(win, trayBounds) {
  win.setOpacity(0);
  positionNearTray(win, trayBounds);
  win.show();
  win.focus();
  win.webContents.send('popover:opening');
  clearTimeout(win.__revealTimer);
  win.__revealTimer = setTimeout(() => revealPopover(win), REVEAL_FALLBACK_MS);
}

function revealPopover(win) {
  if (!win || win.isDestroyed()) return;
  clearTimeout(win.__revealTimer);
  if (win.isVisible()) win.setOpacity(1);
}

/**
 * Creates the tray icon. It only exists while the main window is minimised/closed to the tray
 * (main.cjs creates and destroys it).
 * Left click: toggles the popover. Right click: Open Cue, Pause/Resume, Quit.
 * @param {{
 *   getPopover: () => Electron.BrowserWindow,
 *   openMain: () => void,
 *   quit: () => void,
 *   pause: { get: () => boolean, set: (v: boolean) => void },
 * }} actions
 */
function createTray({ getPopover, openMain, quit, pause }) {
  const tray = new Tray(nativeImage.createFromPath(path.join(ICONS, 'tray.png')), TRAY_GUID);
  tray.setToolTip('Cue');

  const togglePopover = () => {
    const win = getPopover();
    if (win.isVisible()) {
      win.hide();
      return;
    }
    // Clicking the tray icon while the popover is open first blurs (and hides) it;
    // that same click must not reopen it. main.cjs stamps __lastHiddenAt on hide.
    if (Date.now() - (win.__lastHiddenAt ?? 0) < 250) return;
    showPopover(win, tray.getBounds());
  };

  // Built on each right-click so the Pause checkbox always matches the shared flag
  // (it can also change from the popover).
  const buildMenu = () =>
    Menu.buildFromTemplate([
      { label: 'Open Cue', click: openMain },
      { label: 'Pause Cue', type: 'checkbox', checked: pause.get(), click: (item) => pause.set(item.checked) },
      { type: 'separator' },
      { label: 'Quit Cue', click: quit },
    ]);

  tray.on('click', togglePopover);
  tray.on('right-click', () => tray.popUpContextMenu(buildMenu()));

  return tray;
}

module.exports = { createTray, revealPopover };
