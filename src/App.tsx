import { MainWindow } from './windows/main/MainWindow';
import { Onboarding } from './windows/onboarding/Onboarding';
import { CursorOverlay } from './windows/overlay/CursorOverlay';
import { MorphLayer } from './windows/overlay/MorphLayer';
import { Gallery } from './gallery/Gallery';
import { AudioWorker } from './windows/audio/AudioWorker';
import { IslandWindow } from './windows/island/IslandWindow';

export type Route = 'main' | 'onboarding' | 'overlay' | 'gallery' | 'audio' | 'island';

/** Each Electron window loads index.html with its route in the hash, e.g. #/island. */
export function getRoute(): Route {
  const route = window.location.hash.replace(/^#\/?/, '');
  return (['onboarding', 'overlay', 'gallery', 'audio', 'island'] as const).find((r) => r === route) ?? 'main';
}

export function App({ route }: { route: Route }) {
  switch (route) {
    case 'onboarding':
      return <Onboarding />;
    case 'overlay':
      return (
        <>
          <CursorOverlay />
          <MorphLayer />
        </>
      );
    case 'gallery':
      return <Gallery />;
    case 'audio':
      return <AudioWorker />;
    case 'island':
      return <IslandWindow />;
    default:
      return <MainWindow standalone />;
  }
}
