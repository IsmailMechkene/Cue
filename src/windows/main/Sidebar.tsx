import type { PageId } from '../../types';
import { NAV_ITEMS } from '../../data/navigation';
import { RECENT_CHATS } from '../../data/chat';
import { CueLogo, Icon, SearchIcon } from '../../components/icons';
import { Kbd, StatusDot } from '../../components/ui';

interface Props {
  page: PageId;
  activeChat: string;
  onNavigate: (page: PageId) => void;
  onOpenChat: (id: string) => void;
}

export function Sidebar({ page, activeChat, onNavigate, onOpenChat }: Props) {
  return (
    <aside className="sidebar drag">
      <div className="sidebar__brand">
        <CueLogo size={20} />
        <span>Cue</span>
      </div>

      <label className="sidebar__search">
        <SearchIcon />
        <input type="text" aria-label="Search" placeholder="Search" />
      </label>

      {NAV_ITEMS.map((item) => (
        <button
          key={item.id}
          type="button"
          className="nav-item"
          aria-current={page === item.id ? 'page' : undefined}
          onClick={() => onNavigate(item.id)}
        >
          <Icon d={item.icon} />
          {item.label}
        </button>
      ))}

      <span className="section-label sidebar__label">Recent chats</span>
      <div className="sidebar__chats">
        {RECENT_CHATS.map((chat) => (
          <button
            key={chat.id}
            type="button"
            className={`chat-link ${page === 'chat' && activeChat === chat.id ? 'chat-link--active' : ''}`}
            onClick={() => onOpenChat(chat.id)}
          >
            <span className="chat-link__title">{chat.title}</span>
            <span className="chat-link__app">{chat.app}</span>
          </button>
        ))}
      </div>

      <div className="sidebar__footer">
        <StatusDot />
        <span>Ready</span>
        <span title="Hold to talk">
          <Kbd variant="plain">Right Ctrl</Kbd>
        </span>
      </div>
    </aside>
  );
}
