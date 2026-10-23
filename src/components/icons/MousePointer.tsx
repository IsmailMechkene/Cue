import './icons.css';

/** The system arrow pointer, drawn for cursor-state demos. */
export function MousePointer({ x, y }: { x: number; y: number }) {
  return (
    <svg className="mouse-pointer" width={18} height={24} viewBox="0 0 22 28" aria-hidden="true" style={{ left: x, top: y }}>
      <path d="M2 2v20l5.2-4.8 3.4 7.8 3.6-1.6-3.4-7.6H18Z" fill="#000000" stroke="#FFFFFF" strokeWidth={1.8} strokeLinejoin="round" />
    </svg>
  );
}
