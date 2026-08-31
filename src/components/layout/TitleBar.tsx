import { invoke } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { Minus, Sparkles, X } from "lucide-react";
import type { MouseEvent } from "react";

function isRunningInTauri() {
  return "__TAURI_INTERNALS__" in window;
}

export function TitleBar() {
  async function dragWindow(event: MouseEvent<HTMLDivElement>) {
    if (event.button !== 0 || !isRunningInTauri()) return;

    const appWindow = getCurrentWindow();

    try {
      await invoke("set_native_glass", { enabled: false });
      await appWindow.startDragging();
    } finally {
      await invoke("set_native_glass", { enabled: true });
    }
  }

  return (
    <header className="title-bar">
      <div className="title-bar__drag-area" onMouseDown={dragWindow}>
        <div className="cue-wordmark">
          <span className="cue-wordmark__mark" aria-hidden="true">
            C
          </span>
          <span>Cue</span>
        </div>

        <div className="title-bar__tagline liquid-glass">
          <Sparkles size={14} strokeWidth={2} aria-hidden="true" />
          <span>Guiding you through your apps</span>
        </div>
      </div>

      <div className="window-controls" aria-label="Window controls">
        <button
          className="window-control"
          type="button"
          aria-label="Minimize window"
          onClick={() => void getCurrentWindow().minimize()}
        >
          <Minus size={17} aria-hidden="true" />
        </button>
        <button
          className="window-control window-control--close"
          type="button"
          aria-label="Close Cue"
          onClick={() => void getCurrentWindow().close()}
        >
          <X size={17} aria-hidden="true" />
        </button>
      </div>
    </header>
  );
}
