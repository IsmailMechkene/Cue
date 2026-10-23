import { CueTriangle, MousePointer } from '../../icons';
import { CursorStage, MockButton, Place } from '../parts';

/** With reduced motion on, Cue fades out and back in at the target. */
export function ReducedMotionState() {
  return (
    <CursorStage>
      <MockButton x={162} y={66} label="Export" />
      <MousePointer x={30} y={130} />
      <Place x={52} y={150} className="anim-fade-a">
        <CueTriangle />
      </Place>
      <Place x={148} y={72} className="anim-fade-b">
        <CueTriangle />
      </Place>
    </CursorStage>
  );
}
