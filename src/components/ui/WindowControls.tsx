import './ui.css';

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
        <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
          <path d="M2.5 6h7" />
        </svg>
      </button>
      <button
        type="button"
        className="window-controls__button"
        aria-label={maximized ? 'Restore' : 'Maximise'}
        title={decorative ? undefined : maximized ? 'Restore' : 'Maximise'}
        tabIndex={tabIndex}
        onClick={api?.toggleMaximize}
      >
        {maximized ? (
          <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
            <path d="M4.5 2.5h3.5a1.5 1.5 0 0 1 1.5 1.5v3.5" />
            <rect x="2.5" y="4.5" width="5" height="5" rx="1.2" />
          </svg>
        ) : (
          <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
            <rect x="2.5" y="2.5" width="7" height="7" rx="1.6" />
          </svg>
        )}
      </button>
      <button
        type="button"
        className="window-controls__button window-controls__button--close"
        aria-label="Close"
        title={decorative ? undefined : 'Close'}
        tabIndex={tabIndex}
        onClick={api?.close}
      >
        <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
          <path d="M3 3l6 6M9 3l-6 6" />
        </svg>
      </button>
    </div>
  );
}
