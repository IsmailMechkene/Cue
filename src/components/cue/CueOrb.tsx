const waveformHeights = [16, 28, 42, 62, 48, 28, 16];

function Waveform({ side }: { side: "left" | "right" }) {
  return (
    <div className={`cue-wave cue-wave--${side}`} aria-hidden="true">
      {waveformHeights.map((height, index) => (
        <span key={`${side}-${index}`} style={{ height }} />
      ))}
    </div>
  );
}

export function CueOrb() {
  return (
    <div className="cue-orb-scene" aria-label="Cue is ready">
      <Waveform side="left" />
      <div className="cue-orb" aria-hidden="true">
        <span className="cue-orb__shine" />
        <span className="cue-orb__caustic" />
      </div>
      <Waveform side="right" />
    </div>
  );
}
