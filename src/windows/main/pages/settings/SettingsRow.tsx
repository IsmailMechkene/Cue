import type { ReactNode } from 'react';
import { ICON_PATHS } from '../../../../constants/brand';
import { Icon } from '../../../../components/icons';

/** `section` + `icon` draw a tinted tile before the title, as in the island's Settings head. */
export function SettingsGroup({ title, section, icon, children }: { title: string; section?: string; icon?: ReactNode; children: ReactNode }) {
  return (
    <section className="settings-group">
      <h3 className="settings-group__title">
        {icon && <span className={`island-tile island-tile--${section}`}>{icon}</span>}
        {title}
      </h3>
      <div className="settings-group__rows">{children}</div>
    </section>
  );
}

interface RowProps {
  label: string;
  sub?: string;
  children: ReactNode;
}

/** One line in a settings group: label (+ optional sub text) on the left, control on the right. */
export function SettingsRow({ label, sub, children }: RowProps) {
  return (
    <div className={`settings-row ${sub ? 'settings-row--tall' : ''}`}>
      <span className="settings-row__text">
        <span className="settings-row__label">{label}</span>
        {sub && <span className="settings-row__sub">{sub}</span>}
      </span>
      {children}
    </div>
  );
}

interface SelectProps<T extends string> {
  value: T;
  /** Options sharing a `group` are listed under it (consecutive options only). */
  options: readonly { value: T; label: string; group?: string }[];
  onChange: (value: T) => void;
  label: string;
}

/** Value with a chevron; a native <select> sits on top so the OS draws the list. */
export function SettingsSelect<T extends string>({ value, options, onChange, label }: SelectProps<T>) {
  const current = options.find((o) => o.value === value)?.label ?? options[0]?.label ?? '';
  return (
    <span className="settings-value settings-select">
      {current}
      <Icon d={ICON_PATHS.chevronDown} size={12} />
      <select className="settings-select__native" aria-label={label} value={value} onChange={(e) => onChange(e.target.value as T)}>
        {groupOptions(options).map(([group, items]) => {
          const list = items.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ));
          return group ? (
            <optgroup key={group} label={group}>
              {list}
            </optgroup>
          ) : (
            list
          );
        })}
      </select>
    </span>
  );
}

function groupOptions<O extends { group?: string }>(options: readonly O[]): [string | undefined, O[]][] {
  const out: [string | undefined, O[]][] = [];
  for (const o of options) {
    const last = out[out.length - 1];
    if (last && last[0] === o.group) last[1].push(o);
    else out.push([o.group, [o]]);
  }
  return out;
}

interface ButtonProps {
  children: ReactNode;
  danger?: boolean;
  disabled?: boolean;
  onClick?: () => void;
}

export function SettingsButton({ children, danger = false, disabled, onClick }: ButtonProps) {
  return (
    <button type="button" className={`settings-button ${danger ? 'settings-button--danger' : ''}`} disabled={disabled} onClick={onClick}>
      {children}
    </button>
  );
}
