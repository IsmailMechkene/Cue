import { Mic, Plus, Send } from "lucide-react";
import { GlassPanel } from "../ui/GlassPanel";
import { IconButton } from "../ui/IconButton";

export function ChatInput() {
  return (
    <GlassPanel className="chat-input" glow>
      <form onSubmit={(event) => event.preventDefault()}>
        <IconButton label="Add context" icon={<Plus size={25} />} className="chat-input__action" />
        <input aria-label="Ask Cue" placeholder="Ask me anything…" />
        <IconButton label="Use microphone" icon={<Mic size={22} />} className="chat-input__action" />
        <IconButton label="Send request" icon={<Send size={22} />} className="chat-input__send" />
      </form>
    </GlassPanel>
  );
}
