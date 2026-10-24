import type { ReactNode } from 'react';
import { ICON_PATHS } from '../../constants/brand';
import './icons.css';

/** Drawn line width in px, the same at every size (matches WindowControls). */
const STROKE_PX = 1.5;

interface Props {
  /** A single path. Use `children` for icons made of several shapes. */
  d?: string;
  size?: number;
  /** Overrides the constant 1.5px line, in viewBox units. */
  strokeWidth?: number;
  children?: ReactNode;
}

/** Stroke icon in a 24×24 viewBox that inherits `currentColor`. */
export function Icon({ d, size = 16, strokeWidth = (STROKE_PX * 24) / size, children }: Props) {
  return (
    <svg
      className="icon"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {d ? <path d={d} /> : children}
    </svg>
  );
}

export function SearchIcon({ size = 14 }: { size?: number }) {
  return <Icon d={ICON_PATHS.search} size={size} />;
}

export function MicIcon({ size = 16 }: { size?: number }) {
  return <Icon d={ICON_PATHS.mic} size={size} />;
}

/** Filled yellow warning sign used by the confirm banner. */
export function WarningIcon({ size = 20 }: { size?: number }) {
  return (
    <svg className="icon" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 3L22 20H2Z" fill="#FEBC2E" stroke="#FEBC2E" strokeWidth={1.5} strokeLinejoin="round" />
      <path d="M12 10v4.5" stroke="#000000" strokeWidth={2.2} strokeLinecap="round" />
      <circle cx="12" cy="17.2" r="1.2" fill="#000000" />
    </svg>
  );
}
