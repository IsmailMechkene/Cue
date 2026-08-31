import type { ReactNode } from "react";
import { TitleBar } from "./TitleBar";

type AppShellProps = {
  children: ReactNode;
};

export function AppShell({ children }: AppShellProps) {
  return (
    <div className="app-shell">
      <TitleBar />
      {children}
    </div>
  );
}
