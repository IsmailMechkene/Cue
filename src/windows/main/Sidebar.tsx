import { Pause, Play } from 'lucide-react';
import type { ChatSummary, PageId } from '../../types';
import { NAV_ITEMS } from '../../data/navigation';
import { CueLogo, Icon } from '../../components/icons';
import { StatusDot } from '../../components/ui';

interface Props {
  page: PageId;
  chats: ChatSummary[];
  activeChat: string;
  paused: boolean;
  onPause: (paused: boolean) => void;
  onNavigate: (page: PageId) => void;
  onOpenChat: (id: string) => void;
}

/** Island-style sidebar: pages with tinted icon tiles, recent chats, then status and Pause. */
export function Sidebar({ page, chats, activeChat, paused, onPause, onNavigate, onOpenChat }: Props) {
  return (
    <aside className="sidebar drag">
      <div className="sidebar__brand">
        <CueLogo size={24} />
        <span>Cue</span>
      </div>

      {NAV_ITEMS.map((item) => (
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

      {chats.length > 0 && <span className="section-label sidebar__label">Recent chats</span>}
      <div className="sidebar__chats">
        {chats.map((chat) => (
          <button
            key={chat.id}
            type="button"
            className={`chat-link ${page === 'chat' && activeChat === chat.id ? 'chat-link--active' : ''}`}
            title={`${chat.title} · ${chat.app}`}
            onClick={() => onOpenChat(chat.id)}
          >
            <span className="chat-link__title">{chat.title}</span>
          </button>
        ))}
      </div>

      <div className="sidebar__footer">
        <span className="sidebar__status">
          <StatusDot paused={paused} />
          {paused ? 'Paused' : 'Ready'}
        </span>
        <button
          type="button"
          className={`island-pill-btn ${paused ? 'island-pill-btn--on' : ''}`}
          aria-pressed={paused}
          onClick={() => onPause(!paused)}
        >
          {paused ? <Play size={12} strokeWidth={2} /> : <Pause size={12} strokeWidth={2} />}
          {paused ? 'Resume' : 'Pause'}
        </button>
      </div>
    </aside>
  );
}
