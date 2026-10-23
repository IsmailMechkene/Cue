import { MainWindow } from './windows/main/MainWindow';
import { PopoverWindow } from './windows/popover/PopoverWindow';
import { Onboarding } from './windows/onboarding/Onboarding';
import { CursorOverlay } from './windows/overlay/CursorOverlay';
import { Gallery } from './gallery/Gallery';

export type Route = 'main' | 'popover' | 'onboarding' | 'overlay' | 'gallery';

/** Each Electron window loads index.html with its route in the hash, e.g. #/popover. */
export function getRoute(): Route {
  const route = window.location.hash.replace(/^#\/?/, '');
  return (['popover', 'onboarding', 'overlay', 'gallery'] as const).find((r) => r === route) ?? 'main';
}

export function App({ route }: { route: Route }) {
  switch (route) {
    case 'popover':
      return <PopoverWindow />;
    case 'onboarding':
      return <Onboarding />;
    case 'overlay':
      return <CursorOverlay />;
    case 'gallery':
      return <Gallery />;
    default:
      return <MainWindow standalone />;
  }
}
