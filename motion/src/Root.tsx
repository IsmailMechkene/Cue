import '@fontsource/geist/400.css';
import '@fontsource/geist/500.css';
import '@fontsource/geist/600.css';
import '@fontsource/geist/700.css';
import { Composition } from 'remotion';
import { Hero, HERO_FRAMES } from './Hero';

export function Root() {
  return <Composition id="Hero" component={Hero} durationInFrames={HERO_FRAMES} fps={30} width={1280} height={720} />;
}
