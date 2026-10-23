import { CueTriangle, MousePointer } from '../../icons';
import { CueBubble, CursorStage, Place } from '../parts';

/** Pulses while the answer appears in a bubble. */
export function SpeakingState() {
  return (
    <CursorStage>
      <MousePointer x={70} y={60} />
      <Place x={92} y={80} className="anim-pulse">
        <CueTriangle />
      </Place>
      <CueBubble text="Click File, then Export." x={118} y={104} className="anim-bubble" />
    </CursorStage>
  );
}
