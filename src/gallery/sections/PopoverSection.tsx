import { Popover } from '../../windows/popover/Popover';
import { Taskbar } from '../mocks/Taskbar';
import { SectionHeading } from './SectionHeading';

export function PopoverSection() {
  return (
    <>
      <SectionHeading id="popover" num="03" title="Taskbar popover" description="Opens from the Cue icon in the taskbar." />
      <div className="desktop stage-bg" data-screen-label="Popover">
        <Popover />
        <Taskbar />
      </div>
    </>
  );
}
