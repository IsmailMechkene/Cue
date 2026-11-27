import { MainWindow } from '../../windows/main/MainWindow';
import { SectionHeading } from './SectionHeading';

export function MainWindowSection() {
  return (
    <>
      <SectionHeading
        id="window"
        num="02"
        title="Main window"
        description="Chat with Cue, look back at past questions and change settings."
      />
      <MainWindow />
    </>
  );
}
