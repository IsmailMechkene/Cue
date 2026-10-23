import { CueTriangle, MousePointer } from '../../icons';
import { CueBubble, CursorStage, Place } from '../parts';

/** Shakes once, like a wrong password, then explains. */
export function NotFoundState() {
  return (
    <CursorStage>
      <MousePointer x={70} y={60} />
      <Place x={92} y={80} className="anim-shake">
        <CueTriangle />
      </Place>
      <CueBubble text="I can't see that here" grey x={118} y={104} />
    </CursorStage>
  );
}
