import { ACCENT, TRIANGLE_PATH } from '../../constants/brand';
import './icons.css';

/** App icon: white triangle on an accent rounded square. */
export function CueLogo({ size = 28 }: { size?: number }) {
  return (
    <svg className="cue-logo" width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <rect width={64} height={64} rx={size > 40 ? 15 : 14} fill={ACCENT} />
      <path
        d={TRIANGLE_PATH}
        transform="translate(12 12) scale(1.75)"
        fill="#FFFFFF"
        stroke="#FFFFFF"
        strokeWidth={1.6}
        strokeLinejoin="round"
      />
    </svg>
  );
}
