import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { CueTriangle } from '../../components/icons';
import { StatusContent } from './StatusContent';
import { ISLAND, type IslandLayout, type IslandStatus } from './islandView';

interface Props {
  layout: IslandLayout;
  status: IslandStatus | null;
  reduced: boolean;
  capturing: boolean;
  /** The open panel's content (IslandPanel). */
  panel: ReactNode;
  /** The actions under the island, if shown. */
  chips: ReactNode;
  onPanelPointerDown: (target: EventTarget) => void;
  /** The live card's measured size, so main can hover-test it. */
  onLiveSize: (size: { width: number; height: number } | null) => void;
  /** The pointer rests on the notch: it widens a little before the panel opens. */
  peek?: boolean;
  /** Hidden while the main window is open: the notch's triangle pops back in on return. */
  away?: boolean;
}

/**
 * The island's frame. One shape that is a 60 × 7 sliver while idle and grows into the live card
 * (sized to its text: it measures the content and animates to it), and a panel that scales out
 * of the same point. All of it hangs from the notch's top edge, never from the screen edge.
 * Both are always rendered so CSS transitions can reverse mid-animation.
 */
export function IslandShell({ layout, status, reduced, capturing, panel, chips, onPanelPointerDown, onLiveSize, peek = false, away = false }: Props) {
  const open = layout === 'panel' || layout === 'wide';
  const measureRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);

  useLayoutEffect(() => {
    const el = measureRef.current;
    if (!el || layout !== 'status') {
      setSize(null);
      return;
    }
    const read = () => {
      const r = el.getBoundingClientRect();
      setSize({ width: Math.ceil(r.width), height: Math.ceil(r.height) });
    };
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, [layout]);

  useLayoutEffect(() => onLiveSize(layout === 'status' ? (size ?? ISLAND.pill) : null), [layout, size, onLiveSize]);

  const liveStyle = layout === 'status' && size ? ({ width: size.width, height: size.height } as CSSProperties) : undefined;

  return (
    <div className={`island island-theme island--${layout} ${reduced ? 'island--reduced' : ''} ${capturing ? 'island--capture' : ''} ${peek ? 'island--peek' : ''} ${away ? 'island--away' : ''}`}>
      <div className="island__pill" aria-hidden={!status} style={liveStyle}>
        <span className="island__mark" aria-hidden="true">
          <CueTriangle size={7} glow={false} />
        </span>
        <div ref={measureRef} className="island__measure">
          {status && <StatusContent key={status.kind} status={status} />}
        </div>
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
