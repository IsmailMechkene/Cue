import type { ReactNode } from "react";
import { Sidebar } from "./Sidebar";
import { TitleBar } from "./TitleBar";

type AppShellProps = {
  children: ReactNode;
};

export function AppShell({ children }: AppShellProps) {
  return (
    <div className="app-stage">
      <div className="app-shell">
        <TitleBar />
        <div className="app-frame">
          <Sidebar />
          {children}
        </div>
      </div>
    </div>
  );
}
