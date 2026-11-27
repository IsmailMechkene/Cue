import type { ReactNode } from 'react';
import { StatusContent } from './StatusContent';
import type { IslandLayout, IslandStatus } from './islandView';

interface Props {
  layout: IslandLayout;
  status: IslandStatus | null;
  reduced: boolean;
  capturing: boolean;
  /** The open panel's content (IslandPanel). */
  panel: ReactNode;
  /** The chip row under the island, if shown. */
  chips: ReactNode;
  onPanelPointerDown: (target: EventTarget) => void;
}

/**
 * The island's frame. One pill that is a 60 × 7 sliver while idle and grows into the status pill,
 * and a panel that scales out of the same top-centre point. Both are always rendered so CSS
 * transitions can reverse from wherever they are when the state flips mid-animation.
 */
export function IslandShell({ layout, status, reduced, capturing, panel, chips, onPanelPointerDown }: Props) {
  const open = layout === 'panel' || layout === 'wide';
  return (
    <div className={`island island-theme island--${layout} ${reduced ? 'island--reduced' : ''} ${capturing ? 'island--capture' : ''}`}>
      <div className="island__pill" aria-hidden={!status}>
        {status && <StatusContent status={status} />}
      </div>
      <div
        className={`island__panel ${layout === 'wide' ? 'island__panel--wide' : ''}`}
        role="dialog"
        aria-label="Cue"
        aria-hidden={!open}
        inert={!open}
        onPointerDownCapture={(e) => onPanelPointerDown(e.target)}
      >
        {panel}
      </div>
      {chips}
    </div>
  );
}
