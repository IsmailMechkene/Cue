import { WarningIcon } from '../../components/icons';
import './guide.css';

interface Props {
  title: string;
  detail: string;
  actionLabel?: string;
  onAction?: () => void;
  /** Shows a secondary Stop button when set. */
  onCancel?: () => void;
}

/** Shown before a step that can't be undone. Cue waits until the user continues. */
export function ConfirmBanner({ title, detail, actionLabel = 'Continue', onAction, onCancel }: Props) {
  return (
    <div role="alert" className="confirm-banner">
      <WarningIcon />
      <span className="confirm-banner__text">
        <span className="confirm-banner__title">{title}</span>
        <span className="confirm-banner__detail">{detail}</span>
      </span>
      {onCancel && (
        <button type="button" className="confirm-banner__cancel" onClick={onCancel}>
          Stop
        </button>
      )}
      <button type="button" className="confirm-banner__action" onClick={onAction}>
        {actionLabel}
      </button>
    </div>
  );
}
