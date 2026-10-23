import type { ReactNode } from 'react';
import './icons.css';

interface Props {
  /** A single path. Use `children` for icons made of several shapes. */
  d?: string;
  size?: number;
  strokeWidth?: number;
  children?: ReactNode;
}

/** Stroke icon in a 24×24 viewBox that inherits `currentColor`. */
export function Icon({ d, size = 16, strokeWidth = 2, children }: Props) {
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

export function SearchIcon({ size = 13 }: { size?: number }) {
  return (
    <Icon size={size} strokeWidth={2.4}>
      <circle cx="11" cy="11" r="7" />
      <path d="M20 20l-4-4" />
    </Icon>
  );
}

export function MicIcon({ size = 15 }: { size?: number }) {
  return (
    <Icon size={size} strokeWidth={2.4}>
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
    </Icon>
  );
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
