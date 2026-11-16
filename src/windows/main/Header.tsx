import { ICON_PATHS } from '../../constants/brand';
import { Icon } from '../../components/icons';
import { Chip, WindowControls } from '../../components/ui';

interface Props {
  title: string;
  /** Chat page shows the "Looking at …" chip and the new-chat button. */
  showChatTools: boolean;
  /** App the current chat is about; the chip is hidden until there is one. */
  app: string;
  onNewChat: () => void;
  maximized: boolean;
  /** Embedded preview (gallery): controls are drawn but do nothing. */
  decorativeControls: boolean;
}

/** Top bar of the content column: title on the left, page actions + window controls on the right. */
export function Header({ title, showChatTools, app, onNewChat, maximized, decorativeControls }: Props) {
  return (
    <div className="page-header drag">
      <div className="page-header__lead">
        <span className="page-header__title">{title}</span>
        {showChatTools && app && <Chip>Looking at {app}</Chip>}
      </div>

      <div className="page-header__trail">
        {showChatTools && (
          <>
            <button type="button" className="btn-icon page-header__action" aria-label="New chat" title="New chat" onClick={onNewChat}>
              <Icon d={ICON_PATHS.edit} size={16} />
            </button>
            <span className="page-header__divider" aria-hidden="true" />
          </>
        )}
        <WindowControls maximized={maximized} decorative={decorativeControls} />
      </div>
    </div>
  );
}
