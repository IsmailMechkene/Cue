import type { LucideIcon } from "lucide-react";
import { GlassPanel } from "../ui/GlassPanel";

export type Suggestion = {
  label: string;
  icon: LucideIcon;
};

export function SuggestionCard({ label, icon: Icon }: Suggestion) {
  return (
    <GlassPanel className="suggestion-card">
      <button type="button" aria-label={label}>
        <Icon size={25} strokeWidth={1.9} aria-hidden="true" />
        <span>{label}</span>
      </button>
    </GlassPanel>
  );
}
