import { CutlineMock } from '../mocks/CutlineMock';

export function HeroSection() {
  return (
    <section className="hero" data-screen-label="Hero">
      <div className="hero__copy">
        <h1 className="hero__title">
          Ask out loud.
          <br />
          Cue shows you where to click.
        </h1>
        <p className="hero__sub">Hold Ctrl + Alt and ask how to do something. Cue looks at your screen and points to the answer.</p>
      </div>
      <CutlineMock />
    </section>
  );
}
