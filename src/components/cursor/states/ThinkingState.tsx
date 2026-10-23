import { CueTriangle, MousePointer } from '../../icons';
import { CursorStage, Place } from '../parts';

/** The outline traces itself while Cue reads the screen. */
export function ThinkingState() {
  return (
    <CursorStage>
      <MousePointer x={110} y={80} />
      <Place x={132} y={100}>
        <CueTriangle outline />
      </Place>
    </CursorStage>
  );
}
