import type { ReactNode } from 'react';
import './cursor.css';

export function CursorStage({ children }: { children: ReactNode }) {
  return <div className="cursor-stage">{children}</div>;
}

/** Absolutely positions a child inside a CursorStage. */
export function Place({ x, y, className = '', children }: { x: number; y: number; className?: string; children: ReactNode }) {
  return (
    <div className={`cursor-place ${className}`} style={{ left: x, top: y }}>
      {children}
    </div>
  );
}

interface BubbleProps {
  text: string;
  grey?: boolean;
  x: number;
  y: number;
  className?: string;
}

export function CueBubble({ text, grey = false, x, y, className = '' }: BubbleProps) {
  return (
    <div className={`cue-bubble ${grey ? 'cue-bubble--grey' : ''} ${className}`} style={{ left: x, top: y }}>
      {text}
    </div>
  );
}

export function MockButton({ x, y, label }: { x: number; y: number; label: string }) {
  return (
    <div className="mock-button" style={{ left: x, top: y }}>
      {label}
    </div>
  );
}
