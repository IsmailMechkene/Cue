import { BookOpen, Clock3, House, Settings } from "lucide-react";
import { IconButton } from "../ui/IconButton";

const navigationItems = [
  { label: "Home", icon: House, active: true },
  { label: "History", icon: Clock3 },
  { label: "Guides", icon: BookOpen },
  { label: "Settings", icon: Settings },
];

export function Sidebar() {
  return (
    <aside className="sidebar" aria-label="Primary navigation">
      <nav className="sidebar__nav">
        {navigationItems.map(({ label, icon: Icon, active }) => (
          <IconButton
            key={label}
            label={label}
            icon={<Icon size={22} strokeWidth={2} />}
            active={active}
          />
        ))}
      </nav>
    </aside>
  );
}
