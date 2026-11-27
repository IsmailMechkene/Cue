import { useState } from 'react';
import type { PageId } from '../../types';
import { NAV_ITEMS } from '../../data/navigation';
import { RECENT_CHATS, SAMPLE_MESSAGES } from '../../data/chat';
import { useWindowMaximized } from '../../hooks/useWindowMaximized';
import { useChat } from '../../hooks/useChat';
import { useHistory } from '../../hooks/useHistory';
import { usePaused } from '../../hooks/usePaused';
import { useSettings } from '../../hooks/useSettings';
import { talkKeys } from '../../constants/settings';
import { chatGroups, chatMessages } from '../../lib/format';
import { Sidebar } from './Sidebar';
import { Header } from './Header';
import { AppChip } from './AppChip';
import { ChatPage } from './pages/chat/ChatPage';
import { HistoryPage } from './pages/HistoryPage';
import { SettingsPage } from './pages/settings/SettingsPage';
import './MainWindow.css';

interface Props {
  /** True when rendered as its own frameless Electron window (enables drag regions). */
  standalone?: boolean;
}

const MOCK_GROUPS = [{ day: 'Today', items: RECENT_CHATS }];

/**
 * Main app window: sidebar (new chat, chats by day, History, Settings, status) + the selected page.
 * In Electron everything is live. Embedded in the gallery (no window.cue) it shows the mock
 * data from src/data instead.
 */
export function MainWindow({ standalone = false }: Props) {
  const live = standalone && Boolean(window.cue);
  const [page, setPage] = useState<PageId>('chat');
  const maximized = useWindowMaximized();
  const chat = useChat();
  const history = useHistory();
  const [paused, setPaused] = usePaused();
  const [settings] = useSettings();
  const frameClass = standalone
    ? `main-window--standalone app-window ${maximized ? 'main-window--maximized' : ''}`
    : 'window-frame';

  const openChat = (id: string) => {
    window.cue?.chat.open(id);
    setPage('chat');
  };
  const newChat = () => {
    window.cue?.chat.newChat();
    setPage('chat');
  };

  const messages = live ? chatMessages(chat) : SAMPLE_MESSAGES;
  const app = live ? chat.app : 'Cutline';
  const chatTitle = live ? (chat.turns[0]?.question ?? chat.pending ?? 'New chat') : 'Export as MP4';

  let title = NAV_ITEMS.find((n) => n.id === page)?.label ?? '';
  let meta = null;
  if (page === 'chat') {
    title = chatTitle;
    meta = app ? <AppChip app={app} /> : null;
  } else if (page === 'history' && live && history.length > 0) {
    meta = <span className="page-header__count">{history.length} {history.length === 1 ? 'question' : 'questions'}</span>;
  }

  return (
    // Same look as the island (src/styles/island-theme.css): always dark, dot-grid surface.
    <div className={`main-window island-theme island-surface ${frameClass}`}>
      <Sidebar
        page={page}
        chatGroups={live ? chatGroups(history) : MOCK_GROUPS}
        activeChat={live ? chat.id : RECENT_CHATS[0].id}
        paused={paused}
        talkKeys={talkKeys(settings.talkKey)}
        onPause={setPaused}
        onNavigate={setPage}
        onOpenChat={openChat}
        onNewChat={newChat}
      />
      <main className="main-window__content">
        <Header title={title} meta={meta} maximized={maximized} decorativeControls={!standalone} />
        {page === 'chat' && (
          <ChatPage messages={messages} app={app} thinking={live && Boolean(chat.pending)} live={live} firstTime={live && history.length === 0} />
        )}
        {page === 'history' && <HistoryPage live={live} entries={history} onOpen={openChat} />}
        {page === 'settings' && <SettingsPage />}
      </main>
    </div>
  );
}
