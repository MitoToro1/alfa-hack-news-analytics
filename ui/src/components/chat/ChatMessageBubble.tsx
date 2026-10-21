import { cn } from "@/lib/utils";
import type { ChatMessage } from "@/lib/types";
import type { Source } from "@/types/insight";
import { SourceRefs } from "@/components/insight/SourceRefs";

interface ChatMessageBubbleProps {
  message: ChatMessage;
  sources: Source[];
}

export function ChatMessageBubble({ message, sources }: ChatMessageBubbleProps) {
  const isUser = message.role === "user";
  return (
    <div className={cn("flex", isUser ? "justify-end" : "justify-start")}>
      <div
        className={cn(
          "max-w-[80%] rounded-lg px-3 py-2 text-sm",
          isUser ? "bg-alfa-red text-primary-foreground" : "bg-muted",
        )}
      >
        {!isUser ? (
          <div className="mb-1 text-xs font-medium text-ai">Агент · AI</div>
        ) : null}
        {message.text}
        {!isUser && message.source_ids ? (
          <SourceRefs citations={message.source_ids} sources={sources} />
        ) : null}
      </div>
    </div>
  );
}
