import { Kbd } from './Misc';

/** A shortcut, read-only: keys held together, or one key pressed twice. */
export function ShortcutKeys({ keys, twice = false }: { keys: string[]; twice?: boolean }) {
  return (
    <span className="shortcut-keys" aria-label={twice ? `${keys[0]} twice` : keys.join(' + ')}>
      {(twice ? keys.slice(0, 1) : keys).map((k, i) => (
        <span key={k + i} className="shortcut-keys__part">
          {i > 0 && <span className="shortcut-keys__plus">+</span>}
          <Kbd>{k}</Kbd>
        </span>
      ))}
      {twice && <span className="shortcut-keys__plus">twice</span>}
    </span>
  );
}
