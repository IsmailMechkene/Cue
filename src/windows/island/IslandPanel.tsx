import { memo, type ReactNode } from 'react';
import { Pause, Play } from 'lucide-react';
import { ICON_PATHS } from '../../constants/brand';
import { Icon } from '../../components/icons';
import { HistoryPage } from '../main/pages/HistoryPage';
import { GuidesPage } from '../main/pages/guides/GuidesPage';
import type { SettingsSection } from '../main/pages/settings/SettingsPage';
import type { ChatThread, HistoryEntry, Settings } from '../../types';
import { TabStrip, type IslandTab } from './TabStrip';
import { AskTab } from './AskTab';
import { SettingsPanel } from './SettingsPanel';

export type IslandTabId = 'ask' | 'history' | 'guides' | 'settings';

const TABS: IslandTab[] = [
  { id: 'ask', label: 'Ask', icon: ICON_PATHS.chat },
  { id: 'history', label: 'History', icon: ICON_PATHS.history },
  { id: 'guides', label: 'Guides', icon: ICON_PATHS.guides },
];

interface Props {
  tab: IslandTabId;
  onTab: (tab: IslandTabId) => void;
  section: SettingsSection;
  onSection: (id: SettingsSection) => void;
  chat: ChatThread;
  history: HistoryEntry[];
  settings: Settings;
  paused: boolean;
  onPause: (paused: boolean) => void;
}

/**
 * The open island: icon tabs on the left, Pause and Settings on the right, the active tab below.
 * Every pane stays mounted (hidden when inactive) so each keeps its scroll position.
 * Memoised: cursor states streaming in re-render the pill, not every page.
 */
export const IslandPanel = memo(function IslandPanel({ tab, onTab, section, onSection, chat, history, settings, paused, onPause }: Props) {
  const pane = (id: IslandTabId, children: ReactNode) => (
    <div
      id={`island-pane-${id}`}
      role="tabpanel"
      aria-labelledby={id === 'settings' ? undefined : `island-tab-${id}`}
      aria-label={id === 'settings' ? 'Settings' : undefined}
      hidden={tab !== id}
      className="island-panel__pane"
    >
      {children}
    </div>
  );

  return (
    <div className="island-panel__inner">
      <header className="island-panel__head">
        <TabStrip tabs={TABS} active={tab} onSelect={(id) => onTab(id as IslandTabId)} />
        <div className="island-panel__actions">
          <button
            type="button"
            className={`island-pill-btn island-tip ${paused ? 'island-pill-btn--on' : ''}`}
            aria-pressed={paused}
            data-tip={paused ? 'Resume Cue' : 'Pause Cue'}
            onClick={() => onPause(!paused)}
          >
            {paused ? <Play size={12} strokeWidth={2} /> : <Pause size={12} strokeWidth={2} />}
            {paused ? 'Paused' : 'Pause'}
          </button>
          <button
            type="button"
            className={`island-round island-tip ${tab === 'settings' ? 'island-round--on' : ''}`}
            aria-label="Settings"
            aria-pressed={tab === 'settings'}
            data-tip="Settings"
            onClick={() => onTab(tab === 'settings' ? 'ask' : 'settings')}
          >
            <Icon d={ICON_PATHS.settings} size={15} />
          </button>
        </div>
      </header>

      <div className="island-panel__body">
        {pane('ask', <AskTab chat={chat} settings={settings} />)}
        {pane(
          'history',
          <HistoryPage
            live
            entries={history}
            onOpen={(chatId) => {
              if (chatId) window.cue?.chat.open(chatId);
              onTab('ask');
            }}
          />,
        )}
        {pane('guides', <GuidesPage live />)}
        {pane('settings', <SettingsPanel section={section} onSection={onSection} />)}
      </div>
    </div>
  );
});
