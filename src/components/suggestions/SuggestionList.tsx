import { Monitor, Puzzle, Settings2 } from "lucide-react";
import { SuggestionCard, type Suggestion } from "./SuggestionCard";

const suggestions: Suggestion[] = [
  { label: "Install the Claude extension in VS Code", icon: Puzzle },
  { label: "Change the default terminal to zsh", icon: Settings2 },
  { label: "Show me how to set up Git in VS Code", icon: Monitor },
];

export function SuggestionList() {
  return (
    <div className="suggestion-list" aria-label="Suggested walkthroughs">
      {suggestions.map((suggestion) => (
        <SuggestionCard key={suggestion.label} {...suggestion} />
      ))}
    </div>
  );
}
