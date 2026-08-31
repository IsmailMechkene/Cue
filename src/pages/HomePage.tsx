import { ChatInput } from "../components/chat/ChatInput";
import { ActiveAppBadge } from "../components/cue/ActiveAppBadge";
import { CueOrb } from "../components/cue/CueOrb";
import { CueStatus } from "../components/cue/CueStatus";
import { SuggestionList } from "../components/suggestions/SuggestionList";
import type { ActiveApplication } from "../types/app";

const previewActiveApp: ActiveApplication = {
  name: "Visual Studio Code",
  windowTitle: "Cue — Visual Studio Code",
  processName: "Code.exe",
};

export function HomePage() {
  return (
    <main className="home-page">
      <ActiveAppBadge app={previewActiveApp} />

      <div className="home-page__content">
        <CueOrb />
        <CueStatus />
        <SuggestionList />

        <div className="home-page__composer">
          <ChatInput />
          <p className="shortcut-hint">
            Press <kbd>Ctrl</kbd> + <kbd>Space</kbd> to open Cue
          </p>
        </div>
      </div>
    </main>
  );
}
