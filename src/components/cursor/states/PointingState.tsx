import { CueTriangle, MousePointer } from '../../icons';
import { CursorStage, MockButton, Place } from '../parts';

/** Flies to the control, outlines it and nudges toward it. */
export function PointingState() {
  return (
    <CursorStage>
      <MockButton x={162} y={66} label="Export" />
      <div className="demo-ring anim-ring" aria-hidden="true" />
      <MousePointer x={30} y={130} />
      <Place x={52} y={150} className="anim-fly">
        <CueTriangle />
      </Place>
    </CursorStage>
  );
}
