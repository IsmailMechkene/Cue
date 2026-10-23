import './ui.css';

interface Props {
  maximized?: boolean;
  /** Static look for mock windows in the gallery: no actions, not focusable. */
  decorative?: boolean;
}

/** Windows-style minimise / maximise / close caption buttons. */
export function WindowControls({ maximized = false, decorative = false }: Props) {
  const api = decorative ? undefined : window.cue?.window;
  const tabIndex = decorative ? -1 : undefined;

  return (
    <div className="window-controls" aria-hidden={decorative || undefined}>
      <button type="button" className="window-controls__button" aria-label="Minimise" tabIndex={tabIndex} onClick={api?.minimize}>
        <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
          <path d="M0 5.5h10" stroke="currentColor" />
        </svg>
      </button>
      <button
        type="button"
        className="window-controls__button"
        aria-label={maximized ? 'Restore' : 'Maximise'}
        tabIndex={tabIndex}
        onClick={api?.toggleMaximize}
      >
        {maximized ? (
          <svg width="10" height="10" viewBox="0 0 10 10" fill="none" aria-hidden="true">
            <path d="M2.5 2.5V.5h7v7h-2" stroke="currentColor" />
            <rect x=".5" y="2.5" width="7" height="7" stroke="currentColor" />
          </svg>
        ) : (
          <svg width="10" height="10" viewBox="0 0 10 10" fill="none" aria-hidden="true">
            <rect x=".5" y=".5" width="9" height="9" stroke="currentColor" />
          </svg>
        )}
      </button>
      <button
        type="button"
        className="window-controls__button window-controls__button--close"
        aria-label="Close"
        tabIndex={tabIndex}
        onClick={api?.close}
      >
        <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
          <path d="M.5.5l9 9M9.5.5l-9 9" stroke="currentColor" />
        </svg>
      </button>
    </div>
  );
}
