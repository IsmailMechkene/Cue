import { useState } from 'react';
import type { PageId } from '../../types';
import { NAV_ITEMS } from '../../data/navigation';
import { RECENT_CHATS, SAMPLE_MESSAGES } from '../../data/chat';
import { useWindowMaximized } from '../../hooks/useWindowMaximized';
import { useChat } from '../../hooks/useChat';
import { useHistory } from '../../hooks/useHistory';
import { usePaused } from '../../hooks/usePaused';
import { chatMessages, recentChats } from '../../lib/format';
import { Sidebar } from './Sidebar';
import { Header } from './Header';
import { ChatPage } from './pages/chat/ChatPage';
import { HistoryPage } from './pages/HistoryPage';
import { GuidesPage } from './pages/guides/GuidesPage';
import { SettingsPage } from './pages/settings/SettingsPage';
import './MainWindow.css';

interface Props {
  /** True when rendered as its own frameless Electron window (enables drag regions). */
  standalone?: boolean;
}

/**
 * Main app window: sidebar navigation + the selected page.
 * In Electron everything is live (chat, history, guides, settings). Embedded in the gallery
 * (no window.cue) it shows the mock data from src/data instead.
 */
export function MainWindow({ standalone = false }: Props) {
  const live = standalone && Boolean(window.cue);
  const [page, setPage] = useState<PageId>('chat');
  const maximized = useWindowMaximized();
  const chat = useChat();
  const history = useHistory();
  const [paused, setPaused] = usePaused();
  const nav = NAV_ITEMS.find((n) => n.id === page);
  const frameClass = standalone
    ? `main-window--standalone app-window ${maximized ? 'main-window--maximized' : ''}`
    : 'window-frame';

  const openChat = (id: string) => {
    window.cue?.chat.open(id);
    setPage('chat');
  };

  return (
    // Same look as the island (src/styles/island-theme.css): always dark, dot-grid surface.
    <div className={`main-window island-theme island-surface ${frameClass}`}>
      <Sidebar
        page={page}
        chats={live ? recentChats(history) : RECENT_CHATS}
        activeChat={live ? chat.id : RECENT_CHATS[0].id}
        paused={paused}
        onPause={setPaused}
        onNavigate={setPage}
        onOpenChat={openChat}
      />
      <main className="main-window__content">
        <Header
          page={page}
          title={nav?.label ?? ''}
          icon={nav?.icon ?? ''}
          showChatTools={page === 'chat'}
          app={live ? chat.app : 'Cutline'}
          onNewChat={() => window.cue?.chat.newChat()}
          maximized={maximized}
          decorativeControls={!standalone}
        />
        {page === 'chat' &&
          (live ? (
            <ChatPage messages={chatMessages(chat)} thinking={Boolean(chat.pending)} live />
          ) : (
            <ChatPage messages={SAMPLE_MESSAGES} />
          ))}
        {page === 'history' && <HistoryPage live={live} entries={history} onOpen={openChat} />}
        {page === 'guides' && <GuidesPage live={live} />}
        {page === 'settings' && <SettingsPage />}
      </main>
    </div>
  );
}
