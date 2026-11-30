import { useSettings } from '../../hooks/useSettings';
import { talkKeys } from '../../constants/settings';

/** The configured talk keys as chunky keycaps that sink while `pressed`. */
export function TalkKeyCaps({ pressed, size = 'small' }: { pressed: boolean; size?: 'small' | 'large' }) {
  const [settings] = useSettings();
  const keys = talkKeys(settings.talkKey);
  return (
    <span className={`keycaps keycaps--${size} ${pressed ? 'keycaps--pressed' : ''}`} aria-hidden="true">
      {keys.map((k, i) => (
        <span key={k} className="keycaps__group">
          {i > 0 && <span className="keycaps__plus">+</span>}
          <span className="keycaps__cap">{k}</span>
        </span>
      ))}
    </span>
  );
}
