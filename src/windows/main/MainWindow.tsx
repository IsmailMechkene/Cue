import { useState } from 'react';
import type { PageId } from '../../types';
import { NAV_ITEMS } from '../../data/navigation';
import { SAMPLE_MESSAGES } from '../../data/chat';
import { useWindowMaximized } from '../../hooks/useWindowMaximized';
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

/** Main app window: sidebar navigation + the selected page. UI only. */
export function MainWindow({ standalone = false }: Props) {
  const [page, setPage] = useState<PageId>('chat');
  const [activeChat, setActiveChat] = useState('c1');
  const maximized = useWindowMaximized();
  const title = NAV_ITEMS.find((n) => n.id === page)?.label ?? '';
  const frameClass = standalone
    ? `main-window--standalone app-window ${maximized ? 'main-window--maximized' : ''}`
    : 'window-frame';

  return (
    <div className={`main-window ${frameClass}`}>
      <Sidebar
        page={page}
        activeChat={activeChat}
        onNavigate={setPage}
        onOpenChat={(id) => {
          setActiveChat(id);
          setPage('chat');
        }}
      />
      <main className="main-window__content">
        <Header title={title} showChatTools={page === 'chat'} maximized={maximized} decorativeControls={!standalone} />
        {page === 'chat' && <ChatPage messages={SAMPLE_MESSAGES} />}
        {page === 'history' && <HistoryPage onOpen={() => setPage('chat')} />}
        {page === 'guides' && <GuidesPage />}
        {page === 'settings' && <SettingsPage />}
      </main>
    </div>
  );
}
