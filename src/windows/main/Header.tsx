import { ICON_PATHS } from '../../constants/brand';
import { Icon } from '../../components/icons';
import { Chip, WindowControls } from '../../components/ui';
import type { PageId } from '../../types';

interface Props {
  page: PageId;
  title: string;
  /** The page's nav icon, shown in a tinted tile like the island's Settings header. */
  icon: string;
  /** Chat page shows the "Looking at …" chip and the new-chat button. */
  showChatTools: boolean;
  /** App the current chat is about; the chip is hidden until there is one. */
  app: string;
  onNewChat: () => void;
  maximized: boolean;
  /** Embedded preview (gallery): controls are drawn but do nothing. */
  decorativeControls: boolean;
}

/** Top bar of the content column: tile + title on the left, page actions + window controls on the right. */
export function Header({ page, title, icon, showChatTools, app, onNewChat, maximized, decorativeControls }: Props) {
  return (
    <div className="page-header drag">
      <div className="page-header__lead">
        {icon && (
          <span className={`island-tile island-tile--${page} page-header__tile`}>
            <Icon d={icon} size={15} />
          </span>
        )}
        <span className="page-header__title">{title}</span>
        {showChatTools && app && <Chip>Looking at {app}</Chip>}
      </div>

      <div className="page-header__trail">
        {showChatTools && (
          <>
            <button type="button" className="island-round island-tip" aria-label="New chat" data-tip="New chat" onClick={onNewChat}>
              <Icon d={ICON_PATHS.edit} size={14} />
            </button>
            <span className="page-header__divider" aria-hidden="true" />
          </>
        )}
        <WindowControls maximized={maximized} decorative={decorativeControls} />
      </div>
    </div>
  );
}
