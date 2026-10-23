import type { ReactNode } from 'react';
import { ICON_PATHS } from '../../../../constants/brand';
import { Icon } from '../../../../components/icons';

export function SettingsGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="settings-group">
      <h3 className="section-label settings-group__title">{title}</h3>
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

/** Read-only value with a chevron, standing in for a dropdown. */
export function SettingsSelect({ value }: { value: string }) {
  return (
    <span className="settings-value">
      {value}
      <Icon d={ICON_PATHS.chevronDown} size={10} strokeWidth={2.6} />
    </span>
  );
}

export function SettingsButton({ children, danger = false }: { children: ReactNode; danger?: boolean }) {
  return (
    <button type="button" className={`settings-button ${danger ? 'settings-button--danger' : ''}`}>
      {children}
    </button>
  );
}
