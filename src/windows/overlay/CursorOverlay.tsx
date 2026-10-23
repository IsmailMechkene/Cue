import { CURSOR_STATES, type CursorStateId } from '../../components/cursor/cursorStates';
import './overlay.css';

/**
 * Full-screen, click-through, transparent window that will host Cue's cursor.
 * For now it renders one state demo at a fixed spot; following the real pointer is not wired.
 */
export function CursorOverlay({ state = 'idle' }: { state?: CursorStateId }) {
  const { Demo } = CURSOR_STATES.find((s) => s.id === state) ?? CURSOR_STATES[0];

  return (
    <div className="cursor-overlay">
      <div className="cursor-overlay__anchor">
        <Demo />
      </div>
    </div>
  );
}
