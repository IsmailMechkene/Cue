// System tray icon + the taskbar popover window anchored to it.
const path = require('node:path');
const { Tray, Menu, nativeImage, screen } = require('electron');

const ICONS = path.join(__dirname, '..', 'assets', 'icons');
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
 * Creates the tray icon.
 * Left click: restores the main window if it is minimised/closed to the tray, otherwise toggles the popover.
 * Right click: menu with Quick ask (popover), Open Cue, Pause (no-op), Quit.
 * @param {{ getPopover: () => Electron.BrowserWindow, isMainHidden: () => boolean, openMain: () => void, quit: () => void }} actions
 */
function createTray({ getPopover, isMainHidden, openMain, quit }) {
  const tray = new Tray(nativeImage.createFromPath(path.join(ICONS, 'tray.png')));
  tray.setToolTip('Cue');

  // When the popover hides on blur because the tray icon itself was clicked,
  // the click that follows should not open it again straight away.
  let lastHiddenAt = 0;
  const popover = getPopover();
  popover.on('hide', () => {
    lastHiddenAt = Date.now();
  });

  const togglePopover = () => {
    const win = getPopover();
    if (win.isVisible()) {
      win.hide();
      return;
    }
    if (Date.now() - lastHiddenAt < 250) return;
    showPopover(win, tray.getBounds());
  };

  const onClick = () => {
    if (isMainHidden()) openMain();
    else togglePopover();
  };

  // "Pause Cue" is presentational for now: the checkbox toggles but nothing is paused.
  const menu = Menu.buildFromTemplate([
    { label: 'Quick ask', click: () => showPopover(getPopover(), tray.getBounds()) },
    { label: 'Open Cue', click: openMain },
    { label: 'Pause Cue', type: 'checkbox', checked: false },
    { type: 'separator' },
    { label: 'Quit Cue', click: quit },
  ]);

  tray.on('click', onClick);
  tray.on('right-click', () => tray.popUpContextMenu(menu));

  return tray;
}

module.exports = { createTray, revealPopover };
