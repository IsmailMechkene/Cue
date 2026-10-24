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

/** Value with a chevron, standing in for a dropdown (opens nothing yet). */
export function SettingsSelect({ value }: { value: string }) {
  return (
    <button type="button" className="settings-value settings-select">
      {value}
      <Icon d={ICON_PATHS.chevronDown} size={12} />
    </button>
  );
}

export function SettingsButton({ children, danger = false }: { children: ReactNode; danger?: boolean }) {
  return (
    <button type="button" className={`settings-button ${danger ? 'settings-button--danger' : ''}`}>
      {children}
    </button>
  );
}
