import { Code2 } from "lucide-react";
import type { ActiveApplication } from "../../types/app";
import { GlassPanel } from "../ui/GlassPanel";

type ActiveAppBadgeProps = {
  app: ActiveApplication;
};

export function ActiveAppBadge({ app }: ActiveAppBadgeProps) {
  return (
    <GlassPanel className="active-app-badge">
      <span className="active-app-badge__icon" aria-hidden="true">
        <Code2 size={24} strokeWidth={2.2} />
      </span>
      <span className="active-app-badge__copy">
        <strong>{app.name}</strong>
        <small>Active application</small>
      </span>
      <span className="active-app-badge__presence" aria-label="Application detected" />
    </GlassPanel>
  );
}
