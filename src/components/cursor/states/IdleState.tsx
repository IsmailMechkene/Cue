import { CueTriangle, MousePointer } from '../../icons';
import { CursorStage, Place } from '../parts';

/** Drifts gently beside the pointer, waiting. */
export function IdleState() {
  return (
    <CursorStage>
      <MousePointer x={110} y={80} />
      <Place x={132} y={100} className="anim-drift">
        <CueTriangle />
      </Place>
    </CursorStage>
  );
}
