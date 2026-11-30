import { useEffect, useRef, useState } from 'react';
import { CueTriangle, MousePointer } from '../../components/icons';
import { TargetRing, Waveform } from '../../components/ui';
import { useSettings } from '../../hooks/useSettings';
import { TALK_KEY_LABELS } from '../../constants/settings';
import { TalkKeyCaps } from './TalkKeyCaps';
import { useOnboarding, useSfx } from './onboardingContext';

/** One loop of the story, in order. Each beat holds for its duration (ms), then the next begins. */
const BEATS = [
  { name: 'rest', ms: 900 },
  { name: 'hold', ms: 700 },
  { name: 'ask', ms: 1700 },
  { name: 'think', ms: 1100 },
  { name: 'fly', ms: 650 },
  { name: 'land', ms: 2600 },
  { name: 'out', ms: 500 },
] as const;
type Beat = (typeof BEATS)[number]['name'];

const QUESTION = 'How do I export this?';
const LAND = BEATS.findIndex((b) => b.name === 'land');

/**
 * The welcome animation: a tiny app, your pointer and Cue beside it. The talk keys go down, the
 * question types into a mini island, Cue thinks, glides to Export, the ring blooms and the caption
 * says what to click. Loops; sounds play on the first loop only. Reduced motion: the final frame.
 */
export function DemoScene() {
  const { reduced } = useOnboarding();
  const sfx = useSfx();
  const [settings] = useSettings();
  const [index, setIndex] = useState(reduced ? LAND : 0);
  const [typed, setTyped] = useState(reduced ? QUESTION.length : 0);
  const loop = useRef(0);
  const beat: Beat = BEATS[index].name;
  const loud = loop.current === 0;

  // Step through the beats.
  useEffect(() => {
    if (reduced) {
      setIndex(LAND);
      setTyped(QUESTION.length);
      return;
    }
    const timer = setTimeout(() => {
      setIndex((i) => {
        if (i === BEATS.length - 1) loop.current += 1;
        return (i + 1) % BEATS.length;
      });
    }, BEATS[index].ms);
    return () => clearTimeout(timer);
  }, [index, reduced]);

  // Sounds for the beat that just started.
  useEffect(() => {
    if (reduced || !loud) return;
    if (beat === 'hold') sfx('key');
    if (beat === 'think') sfx('pop');
    if (beat === 'fly') sfx('whoosh');
    if (beat !== 'land') return;
    const timer = setTimeout(() => sfx('chime'), 120);
    return () => clearTimeout(timer);
  }, [beat, loud, reduced, sfx]);

  // The question types in during "ask"; it clears when the loop starts again.
  useEffect(() => {
    if (reduced) return;
    if (beat === 'rest') setTyped(0);
    if (beat !== 'ask') return;
    const timer = setInterval(() => setTyped((n) => Math.min(n + 1, QUESTION.length)), 55);
    return () => clearInterval(timer);
  }, [beat, reduced]);

  const held = beat === 'hold' || beat === 'ask';
  const asked = held || beat === 'think' || beat === 'fly' || beat === 'land';
  const label = beat === 'hold' ? 0 : beat === 'ask' ? 1 : beat === 'rest' || beat === 'out' ? -1 : 2;
  const keyName = TALK_KEY_LABELS[settings.talkKey];

  return (
    <figure className="demo">
      <div className={`demo-scene demo-scene--${beat} ${reduced ? 'demo-scene--still' : ''}`} aria-hidden="true">
        <div className={`demo-scene__island ${asked ? 'demo-scene__island--open' : ''}`}>
          <span className="demo-scene__question">{QUESTION.slice(0, typed)}</span>
        </div>

        <div className="demo-app">
          <div className="demo-app__bar">
            <span className="demo-app__title">Photos</span>
            <span className="demo-app__controls">
              <span />
              <span />
              <span />
            </span>
          </div>
          <div className="demo-app__tools">
            <span className="demo-app__tool demo-app__tool--edit">Edit</span>
            <span className="demo-app__tool demo-app__tool--share">Share</span>
            <span className="demo-app__tool demo-app__tool--export">Export</span>
          </div>
          <div className="demo-app__photo">
            <span className="demo-app__sun" />
            <span className="demo-app__hill demo-app__hill--back" />
            <span className="demo-app__hill demo-app__hill--front" />
          </div>
        </div>

        <div className="demo-scene__ring">
          <TargetRing />
        </div>
        <div className="demo-scene__caption">Click Export</div>

        <MousePointer x={226} y={96} />
        <div className="demo-scene__wave">
          <Waveform />
        </div>
        <div className="demo-scene__cue">
          <CueTriangle size={20} outline={beat === 'think'} />
        </div>

        <div className="demo-scene__keys">
          <TalkKeyCaps pressed={held} />
        </div>
      </div>

      <figcaption className="demo__beats">
        {[`Hold ${keyName}`, 'Ask out loud', 'Cue points'].map((text, i) => (
          <span key={text} className={`demo__beat ${label === i || (reduced && i === 2) ? 'demo__beat--on' : ''}`}>
            <span className="demo__beat-dot" />
            {text}
          </span>
        ))}
      </figcaption>
    </figure>
  );
}
