import type { ReactNode } from 'react';
import { WindowControls } from '../../components/ui';

interface Props {
  title: string;
  /** Next to the title: the chat's app, a result count… */
  meta?: ReactNode;
  maximized: boolean;
  /** Embedded preview (gallery): controls are drawn but do nothing. */
  decorativeControls: boolean;
}

/** Top bar of the content column: title and its context on the left, window controls on the right. */
export function Header({ title, meta, maximized, decorativeControls }: Props) {
  return (
    <div className="page-header drag">
      <div className="page-header__lead">
        <span className="page-header__title" title={title}>
          {title}
        </span>
        {meta}
      </div>
      <div className="page-header__trail">
        <WindowControls maximized={maximized} decorative={decorativeControls} />
      </div>
    </div>
  );
}
