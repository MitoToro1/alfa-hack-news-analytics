"use client";

import { useCallback, useState } from "react";
import { ChatPanel } from "@/components/chat/ChatPanel";
import { InsightPanel } from "@/components/insight/InsightPanel";
import { Header } from "@/components/layout/Header";
import { NewsFeed } from "@/components/news/NewsFeed";
import { getInsight, getInsights } from "@/lib/api";
import { useAgentChat } from "@/lib/use-agent-chat";
import { useAsyncData } from "@/lib/use-async-data";

const CHAT_PANEL_ID = "agent-chat-panel";

export function Workspace({ clientId }: { clientId: string }) {
  const feed = useAsyncData(useCallback(() => getInsights(clientId), [clientId]));
  const agentChat = useAgentChat();

  // Чат по умолчанию свёрнут.
  const [chatOpen, setChatOpen] = useState(false);

  // Пока пользователь ничего не выбрал, открыта первая (самая важная) новость.
  const [pickedId, setPickedId] = useState<string | undefined>();
  const items = feed.status === "ok" ? feed.data : [];
  const selected = items.find((i) => i.insight_id === pickedId) ?? items[0];
  const selectedId = selected?.insight_id;

  const detail = useAsyncData(
    useCallback(
      () => (selectedId ? getInsight(clientId, selectedId) : Promise.resolve(null)),
      [clientId, selectedId],
    ),
  );

  const detailData = detail.status === "ok" ? detail.data : null;

  return (
    <div className="flex h-full flex-col">
      <Header
        companyName={detailData?.insight.client_context.company_name}
        chatOpen={chatOpen}
        chatPanelId={CHAT_PANEL_ID}
        onToggleChat={() => setChatOpen((open) => !open)}
      />
      <main className="relative flex min-h-0 flex-1">
        <div className="flex min-h-0 w-[380px] min-w-[280px] max-w-[40%] shrink-0 flex-col border-r bg-secondary/40">
          <NewsFeed state={feed} selectedId={selectedId} onSelect={setPickedId} />
        </div>
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          <InsightPanel selected={selected} state={detail} />
        </div>
        {chatOpen ? (
          <ChatPanel
            id={CHAT_PANEL_ID}
            turns={agentChat.turns}
            busy={agentChat.busy}
            sources={detailData?.insight.sources ?? []}
            onAsk={agentChat.ask}
            onClose={() => setChatOpen(false)}
          />
        ) : null}
      </main>
    </div>
  );
}
