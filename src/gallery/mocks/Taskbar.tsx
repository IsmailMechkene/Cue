import { CueLogo } from '../../components/icons';
import './mocks.css';

/** Windows taskbar strip with the Cue tray icon and a clock. */
export function Taskbar() {
  return (
    <div className="taskbar">
      <div className="taskbar__icon">
        <CueLogo size={20} />
      </div>
      <span className="taskbar__clock">
        <span>10:44</span>
        <span>23/10/2026</span>
      </span>
    </div>
  );
}
