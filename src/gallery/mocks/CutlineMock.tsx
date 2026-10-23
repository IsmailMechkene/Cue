import { CueTriangle } from '../../components/icons';
import { TargetRing, WindowControls } from '../../components/ui';
import './mocks.css';

/** Fake video editor with Cue pointing at its Export button (hero image). */
export function CutlineMock() {
  return (
    <div className="window-frame">
      <div className="cutline__bar">
        <span className="cutline__app">Cutline</span>
        <span className="cutline__file">Summer trip.cut</span>
        <div className="cutline__export-wrap">
          <div className="cutline__export">Export</div>
          <TargetRing />
          <CueTriangle size={22} className="cutline__cursor" />
          <div className="cutline__bubble">Click Export, then choose MP4.</div>
        </div>
        <WindowControls decorative />
      </div>
      <div className="cutline__body">
        <div className="cutline__media">
          <div />
          <div />
          <div />
        </div>
        <div className="cutline__editor">
          <div className="cutline__preview" />
          <div className="cutline__timeline" />
        </div>
      </div>
    </div>
  );
}
