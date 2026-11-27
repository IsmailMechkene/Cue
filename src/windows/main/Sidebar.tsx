import { Pause, Play, SquarePen } from 'lucide-react';
import type { ChatSummary, PageId } from '../../types';
import { NAV_ITEMS } from '../../data/navigation';
import { CueLogo, Icon } from '../../components/icons';
import { ShortcutKeys, StatusDot } from '../../components/ui';

interface Props {
  page: PageId;
  /** Chats under day headings, newest first. */
  chatGroups: { day: string; items: ChatSummary[] }[];
  activeChat: string;
  paused: boolean;
  talkKeys: string[];
  onPause: (paused: boolean) => void;
  onNavigate: (page: PageId) => void;
  onOpenChat: (id: string) => void;
  onNewChat: () => void;
}

/**
 * New chat on top, then the chats themselves (by day, with the app each was about), then
 * History and Settings, and a status card with the talk shortcut and Pause.
 */
export function Sidebar({ page, chatGroups, activeChat, paused, talkKeys, onPause, onNavigate, onOpenChat, onNewChat }: Props) {
  const pages = NAV_ITEMS.filter((n) => n.id !== 'chat');
  return (
    <aside className="sidebar drag">
      <div className="sidebar__brand">
        <CueLogo size={24} />
        <span>Cue</span>
      </div>

      <button type="button" className="sidebar__new" onClick={onNewChat}>
        <SquarePen size={15} strokeWidth={1.8} />
        New chat
      </button>

      <div className="sidebar__chats">
        {chatGroups.length === 0 && <p className="sidebar__empty">Questions you ask show up here, one row per chat.</p>}
        {chatGroups.map((group) => (
          <section key={group.day} className="sidebar__group">
            <span className="section-label sidebar__label">{group.day}</span>
            {group.items.map((chat) => (
              <button
                key={chat.id}
                type="button"
                className={`chat-link ${page === 'chat' && activeChat === chat.id ? 'chat-link--active' : ''}`}
                title={chat.title}
                onClick={() => onOpenChat(chat.id)}
              >
                <span className="chat-link__title">{chat.title}</span>
                {chat.app && <span className="chat-link__app">{chat.app}</span>}
              </button>
            ))}
          </section>
        ))}
      </div>

      <nav className="sidebar__nav">
        {pages.map((item) => (
          <button
            key={item.id}
            type="button"
            className="nav-item"
            aria-current={page === item.id ? 'page' : undefined}
            onClick={() => onNavigate(item.id)}
          >
            <span className={`island-tile island-tile--${item.id}`}>
              <Icon d={item.icon} size={13} />
            </span>
            {item.label}
          </button>
        ))}
      </nav>

      <div className={`sidebar__status ${paused ? 'sidebar__status--paused' : ''}`}>
        <div className="sidebar__status-text">
          <span className="sidebar__status-line">
            <StatusDot paused={paused} />
            {paused ? 'Paused' : 'Ready'}
          </span>
          {paused ? (
            <span className="sidebar__status-sub">Shortcuts are off</span>
          ) : (
            <span className="sidebar__status-sub">
              <ShortcutKeys keys={talkKeys} /> to talk
            </span>
          )}
        </div>
        <button
          type="button"
          className={`island-round sidebar__pause ${paused ? 'island-round--on' : ''}`}
          aria-label={paused ? 'Resume' : 'Pause'}
          title={paused ? 'Resume' : 'Pause'}
          aria-pressed={paused}
          onClick={() => onPause(!paused)}
        >
          {paused ? <Play size={13} strokeWidth={2} /> : <Pause size={13} strokeWidth={2} />}
        </button>
      </div>
    </aside>
  );
}
