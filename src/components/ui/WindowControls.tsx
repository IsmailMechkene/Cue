import { Copy, Minus, Square, X } from 'lucide-react';
import './ui.css';

/** Lucide icons at a constant 1.5px line, like `Icon`. */
const ICON = { size: 14, strokeWidth: 1.5, absoluteStrokeWidth: true, 'aria-hidden': true } as const;
/** Square and Copy fill their box, so they read larger than – and ✕ at the same size. */
const BOX_ICON = { ...ICON, size: 12 } as const;

interface Props {
  maximized?: boolean;
  /** Static look for mock windows in the gallery: no actions, not focusable. */
  decorative?: boolean;
}

/** Cue-styled minimise / maximise / close buttons for the frameless windows. */
export function WindowControls({ maximized = false, decorative = false }: Props) {
  const api = decorative ? undefined : window.cue?.window;
  const tabIndex = decorative ? -1 : undefined;

  return (
    <div className="window-controls" aria-hidden={decorative || undefined}>
      <button
        type="button"
        className="window-controls__button"
        aria-label="Minimise"
        title={decorative ? undefined : 'Minimise'}
        tabIndex={tabIndex}
        onClick={api?.minimize}
      >
        <Minus {...ICON} />
      </button>
      <button
        type="button"
        className="window-controls__button"
        aria-label={maximized ? 'Restore' : 'Maximise'}
        title={decorative ? undefined : maximized ? 'Restore' : 'Maximise'}
        tabIndex={tabIndex}
        onClick={api?.toggleMaximize}
      >
        {maximized ? <Copy {...BOX_ICON} /> : <Square {...BOX_ICON} />}
      </button>
      <button
        type="button"
        className="window-controls__button window-controls__button--close"
        aria-label="Close"
        title={decorative ? undefined : 'Close'}
        tabIndex={tabIndex}
        onClick={api?.close}
      >
        <X {...ICON} />
      </button>
    </div>
  );
}
