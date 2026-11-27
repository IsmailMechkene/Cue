import { SETTINGS_ICONS as SECTION_ICONS, SETTINGS_SECTIONS, SettingsPage, type SettingsSection } from '../main/pages/settings/SettingsPage';

interface Props {
  section: SettingsSection;
  onSection: (id: SettingsSection) => void;
}

/** Settings in the wide island: a sidebar of sections, one section of the Settings page at a time. */
export function SettingsPanel({ section, onSection }: Props) {
  const current = SETTINGS_SECTIONS.find((s) => s.id === section) ?? SETTINGS_SECTIONS[0];
  const CurrentIcon = SECTION_ICONS[current.id];

  return (
    <div className="island-settings">
      <nav className="island-settings__nav" aria-label="Settings sections">
        {SETTINGS_SECTIONS.map(({ id, label }) => {
          const SectionIcon = SECTION_ICONS[id];
          return (
            <button
              key={id}
              type="button"
              aria-current={id === section ? 'page' : undefined}
              className={`island-settings__item ${id === section ? 'island-settings__item--active' : ''}`}
              onClick={() => onSection(id)}
            >
              <span className={`island-tile island-tile--${id}`}>
                <SectionIcon size={13} strokeWidth={1.9} />
              </span>
              {label}
            </button>
          );
        })}
      </nav>
      <div className="island-settings__content">
        <header className="island-settings__head">
          <span className={`island-tile island-tile--lg island-tile--${current.id}`}>
            <CurrentIcon size={18} strokeWidth={1.8} />
          </span>
          <h2 className="island-settings__title">{current.label}</h2>
        </header>
        <SettingsPage section={current.id} />
      </div>
    </div>
  );
}
