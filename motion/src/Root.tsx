import '@fontsource/geist/400.css';
import '@fontsource/geist/500.css';
import '@fontsource/geist/600.css';
import '@fontsource/geist/700.css';
import { Composition } from 'remotion';
import { Hero, HERO_FRAMES } from './Hero';
import { Demo, DEMO_FRAMES } from './demo/Demo';

export function Root() {
  return (
    <>
      <Composition id="Hero" component={Hero} durationInFrames={HERO_FRAMES} fps={30} width={1280} height={720} />
      <Composition id="Demo" component={Demo} durationInFrames={DEMO_FRAMES} fps={30} width={1920} height={1080} defaultProps={{ music: 'app-explainer' }} />
    </>
  );
}
