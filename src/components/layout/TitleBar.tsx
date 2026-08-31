import { getCurrentWindow } from "@tauri-apps/api/window";
import { Maximize2, Minus, Sparkles, X } from "lucide-react";

const appWindow = getCurrentWindow();

export function TitleBar() {
  return (
    <header className="title-bar">
      <div className="title-bar__drag-area" data-tauri-drag-region>
        <div className="cue-wordmark" data-tauri-drag-region>
          <span className="cue-wordmark__mark" aria-hidden="true">
            C
          </span>
          <span data-tauri-drag-region>Cue</span>
        </div>

        <div className="title-bar__tagline liquid-glass" data-tauri-drag-region>
          <Sparkles size={14} strokeWidth={2} aria-hidden="true" />
          <span data-tauri-drag-region>Guiding you through your apps</span>
        </div>
      </div>

      <div className="window-controls" aria-label="Window controls">
        <button
          className="window-control"
          type="button"
          aria-label="Minimize window"
          onClick={() => void appWindow.minimize()}
        >
          <Minus size={17} aria-hidden="true" />
        </button>
        <button
          className="window-control"
          type="button"
          aria-label="Maximize or restore window"
          onClick={() => void appWindow.toggleMaximize()}
        >
          <Maximize2 size={15} aria-hidden="true" />
        </button>
        <button
          className="window-control window-control--close"
          type="button"
          aria-label="Close Cue"
          onClick={() => void appWindow.close()}
        >
          <X size={17} aria-hidden="true" />
        </button>
      </div>
    </header>
  );
}
