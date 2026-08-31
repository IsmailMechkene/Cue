import { getCurrentWindow } from "@tauri-apps/api/window";

const appWindow = getCurrentWindow();

export function TitleBar() {
  return (
    <header className="title-bar">
      <div className="title-bar__drag-area" data-tauri-drag-region>
        <div className="cue-wordmark">
          <span className="cue-wordmark__mark" aria-hidden="true">
            C
          </span>
          <span>Cue</span>
        </div>

        <div className="title-bar__tagline">✧&nbsp; Guiding you through your apps</div>
      </div>

      <div className="window-controls" aria-label="Window controls">
        <button
          className="window-control"
          type="button"
          aria-label="Minimize window"
          onClick={() => void appWindow.minimize()}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M5 12h14" />
          </svg>
        </button>
        <button
          className="window-control"
          type="button"
          aria-label="Maximize or restore window"
          onClick={() => void appWindow.toggleMaximize()}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <rect x="6.5" y="6.5" width="11" height="11" rx="0.5" />
          </svg>
        </button>
        <button
          className="window-control window-control--close"
          type="button"
          aria-label="Close Cue"
          onClick={() => void appWindow.close()}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="m7 7 10 10M17 7 7 17" />
          </svg>
        </button>
      </div>
    </header>
  );
}
