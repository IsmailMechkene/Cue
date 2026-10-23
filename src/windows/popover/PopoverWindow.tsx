import { useEffect, useRef } from 'react';
import { Popover } from './Popover';
import './Popover.css';

/**
 * The popover as its own tray-anchored Electron window.
 * Escape hides it, and the ask box gets focus each time the tray opens it.
 */
export function PopoverWindow() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const focusAsk = () => ref.current?.querySelector('input')?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') window.cue?.popover.hide();
    };
    window.addEventListener('focus', focusAsk);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('focus', focusAsk);
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  return (
    <div ref={ref} className="popover-window app-window">
      <Popover />
    </div>
  );
}
