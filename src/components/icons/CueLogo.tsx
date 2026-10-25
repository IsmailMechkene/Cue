import { ACCENT, LOGO_PATHS, LOGO_SMALL_PATHS } from '../../constants/brand';
import './icons.css';

/** App icon: white C-and-pointer mark on an accent rounded square. 24px and under uses the small cut. */
export function CueLogo({ size = 28 }: { size?: number }) {
  const small = size <= 24;
  const { ring, pointer } = small ? LOGO_SMALL_PATHS : LOGO_PATHS;
  // Same placement as scripts/generate-icons.py: the mark fills 68% (small cut 84%) of the tile, centred.
  const scale = small ? 0.84 : 0.68;
  const offset = 128 - 128 * scale;
  return (
    <svg className="cue-logo" width={size} height={size} viewBox="0 0 256 256" aria-hidden="true">
      <rect width={256} height={256} rx={size > 40 ? 60 : 56} fill={ACCENT} />
      <g transform={`translate(${offset} ${offset}) scale(${scale})`} fill="#FFFFFF">
        <path d={ring} />
        <path d={pointer} />
      </g>
    </svg>
  );
}
