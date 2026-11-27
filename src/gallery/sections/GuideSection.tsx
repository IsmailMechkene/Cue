import { ConfirmBanner } from '../../windows/guide/ConfirmBanner';
import { SheetMock } from '../mocks/SheetMock';
import { SectionHeading } from './SectionHeading';

export function GuideSection() {
  return (
    <>
      <SectionHeading
        id="guide"
        num="03"
        title="Guide mode"
        description="For multi-step tasks, Cue points to one control at a time. Click Next to move on."
      />
      <div className="guide-stage stage-bg" data-screen-label="Guide mode">
        <SheetMock />
        <div className="guide-stage__caption">
          <span>Before a step that can't be undone</span>
          <ConfirmBanner title="This deletes the sheet" detail="Cue paused so you can check first" />
        </div>
      </div>
    </>
  );
}
