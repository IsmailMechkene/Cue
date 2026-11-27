import type { CSSProperties, KeyboardEvent } from 'react';
import { Icon } from '../../components/icons';

export interface IslandTab { id: string; label: string; icon: string; }

interface Props {
  tabs: IslandTab[];
  active: string;
  onSelect: (id: string) => void;
}

/**
 * Icon-only segmented tabs. A selected background slides under the active tab.
 * Left/Right (and Home/End) move between tabs while the strip has focus.
 */
export function TabStrip({ tabs, active, onSelect }: Props) {
  const index = Math.max(0, tabs.findIndex((t) => t.id === active));

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const moves: Record<string, number> = { ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: tabs.length - 1 };
    if (!(e.key in moves)) return;
    e.preventDefault();
    const next = tabs[(moves[e.key] + tabs.length) % tabs.length];
    onSelect(next.id);
    e.currentTarget.querySelector<HTMLButtonElement>(`#island-tab-${next.id}`)?.focus();
  };

  return (
    <div className="island-tabs" role="tablist" aria-label="Cue" onKeyDown={onKeyDown}>
      {/* Hidden while no tab of this strip is selected (Settings is open). */}
      <span
        className={`island-tabs__thumb ${tabs.some((t) => t.id === active) ? '' : 'island-tabs__thumb--none'}`}
        style={{ '--i': index } as CSSProperties}
        aria-hidden="true"
      />
      {tabs.map((tab) => (
        <button
          key={tab.id}
          id={`island-tab-${tab.id}`}
          type="button"
          role="tab"
          aria-selected={tab.id === active}
          aria-controls={`island-pane-${tab.id}`}
          aria-label={tab.label}
          data-tip={tab.label}
          tabIndex={tab.id === active ? 0 : -1}
          className={`island-tabs__tab island-tip ${tab.id === active ? 'island-tabs__tab--active' : ''}`}
          onClick={() => onSelect(tab.id)}
        >
          <Icon d={tab.icon} size={15} />
        </button>
      ))}
    </div>
  );
}
