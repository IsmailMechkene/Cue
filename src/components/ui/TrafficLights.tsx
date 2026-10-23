import './ui.css';

/** Decorative close / minimise / zoom dots. Not wired to window controls yet. */
export function TrafficLights() {
  return (
    <div className="traffic-lights" aria-hidden="true">
      <span />
      <span />
      <span />
    </div>
  );
}
