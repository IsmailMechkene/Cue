import { MousePointer } from '../../icons';
import { Waveform } from '../../ui';
import { CursorStage, Place } from '../parts';

/** Becomes a live waveform while the talk key is held. */
export function ListeningState() {
  return (
    <CursorStage>
      <MousePointer x={110} y={80} />
      <Place x={132} y={102}>
        <Waveform />
      </Place>
    </CursorStage>
  );
}
