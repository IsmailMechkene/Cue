import { CueLogo } from '../components/icons';
import { HeroSection } from './sections/HeroSection';
import { CursorStatesSection } from './sections/CursorStatesSection';
import { MainWindowSection } from './sections/MainWindowSection';
import { PopoverSection } from './sections/PopoverSection';
import { GuideSection } from './sections/GuideSection';
import { FirstRunSection } from './sections/FirstRunSection';
import './gallery.css';

const LINKS = [
  ['#states', 'States'],
  ['#window', 'Window'],
  ['#popover', 'Popover'],
  ['#guide', 'Guide mode'],
  ['#firstrun', 'First run'],
];

/** Design overview page: every Cue surface on one scrollable page (route #/gallery). */
export function Gallery() {
  return (
    <div className="gallery">
      <header className="gallery__header">
        <CueLogo />
        <span className="gallery__brand">Cue</span>
        <nav className="gallery__nav">
          {LINKS.map(([href, label]) => (
            <a key={href} href={href} onClick={(e) => scrollTo(e, href)}>
              {label}
            </a>
          ))}
        </nav>
      </header>
      <HeroSection />
      <CursorStatesSection />
      <MainWindowSection />
      <PopoverSection />
      <GuideSection />
      <FirstRunSection />
    </div>
  );
}

// The app uses the hash for routing, so in-page links scroll instead of navigating.
function scrollTo(e: React.MouseEvent, href: string) {
  e.preventDefault();
  document.querySelector(href)?.scrollIntoView({ behavior: 'smooth' });
}
