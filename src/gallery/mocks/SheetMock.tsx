import { useState } from 'react';
import { DEMO_GUIDE_STEPS, DEMO_TOOLS } from '../../data/guides';
import { CueTriangle } from '../../components/icons';
import { TargetRing, WindowControls } from '../../components/ui';
import { GuideStepBubble } from '../../windows/guide/GuideStepBubble';
import './mocks.css';

const CELLS = Array.from({ length: 30 }, (_, i) => i);

/** Fake spreadsheet that walks through the demo guide one toolbar button at a time. */
export function SheetMock() {
  const [stepIndex, setStepIndex] = useState(0);
  const step = DEMO_GUIDE_STEPS[stepIndex];

  return (
    <div className="window-frame sheet">
      <div className="sheet__bar">
        <span>Q3 report</span>
        <span className="sheet__controls">
          <WindowControls decorative />
        </span>
      </div>
      <div className="sheet__tools">
        {DEMO_TOOLS.map((label, i) => (
          <div key={label} className="sheet__tool">
            <div className="sheet__tool-label">{label}</div>
            {i === step.toolIndex && (
              <>
                <TargetRing />
                <CueTriangle size={18} className="sheet__tool-cursor" />
                <div className="sheet__tool-bubble">
                  <GuideStepBubble
                    step={stepIndex + 1}
                    total={DEMO_GUIDE_STEPS.length}
                    text={step.text}
                    onNext={() => setStepIndex((s) => (s + 1) % DEMO_GUIDE_STEPS.length)}
                    onStop={() => setStepIndex(0)}
                  />
                </div>
              </>
            )}
          </div>
        ))}
      </div>
      <div className="sheet__grid" aria-hidden="true">
        {CELLS.map((i) => (
          <div key={i} className={`sheet__cell ${i < 6 ? 'sheet__cell--head' : ''}`} />
        ))}
      </div>
    </div>
  );
}
