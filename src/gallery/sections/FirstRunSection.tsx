import { WelcomeStep } from '../../windows/onboarding/steps/WelcomeStep';
import { PermissionsStep } from '../../windows/onboarding/steps/PermissionsStep';
import { TryItStep } from '../../windows/onboarding/steps/TryItStep';
import { SectionHeading } from './SectionHeading';

export function FirstRunSection() {
  return (
    <>
      <SectionHeading id="firstrun" num="04" title="First run" description="Three short screens in one small window." />
      <div className="firstrun-grid" data-screen-label="First run">
        <WelcomeStep />
        <PermissionsStep />
        <TryItStep />
      </div>
    </>
  );
}
