"use client";

import { useCallback, useState } from "react";
import { ChatPanel } from "@/components/chat/ChatPanel";
import { InsightPanel } from "@/components/insight/InsightPanel";
import { Header } from "@/components/layout/Header";
import { NewsFeed } from "@/components/news/NewsFeed";
import { getInsight, getInsights } from "@/lib/api";
import type { MockMode } from "@/lib/mock-mode";
import { useAgentChat } from "@/lib/use-agent-chat";
import { useAsyncData } from "@/lib/use-async-data";

const CHAT_PANEL_ID = "agent-chat-panel";

export function Workspace({
  clientId,
  mockMode = null,
}: {
  clientId: string;
  mockMode?: MockMode | null;
}) {
  const feed = useAsyncData(
    useCallback(() => getInsights(clientId, mockMode), [clientId, mockMode]),
  );
  const agentChat = useAgentChat(mockMode);

  // Чат по умолчанию свёрнут.
  const [chatOpen, setChatOpen] = useState(false);

  // Пока пользователь ничего не выбрал, открыта первая (самая важная) новость.
  const [pickedId, setPickedId] = useState<string | undefined>();
  const items = feed.state.status === "ok" ? feed.state.data : [];
  const selected = items.find((i) => i.insight_id === pickedId) ?? items[0];
  const selectedId = selected?.insight_id;

  const detail = useAsyncData(
    useCallback(
      () => getInsight(clientId, selectedId, mockMode),
      [clientId, selectedId, mockMode],
    ),
  );

  const detailData = detail.state.status === "ok" ? detail.state.data : null;
  // Имя клиента не сбрасываем, пока грузится другая новость или у неё нет разбора.
  const loadedName = detailData?.insight.client_context.company_name;
  const [companyName, setCompanyName] = useState<string | undefined>();
  if (loadedName && loadedName !== companyName) setCompanyName(loadedName);
  // Пока лента грузится, карточку тоже показываем как загрузку.
  const detailState =
    feed.state.status === "loading" ? { status: "loading" as const } : detail.state;

  return (
    <div className="flex h-full flex-col">
      <Header
        companyName={companyName}
        chatOpen={chatOpen}
        chatPanelId={CHAT_PANEL_ID}
        onToggleChat={() => setChatOpen((open) => !open)}
      />
      <main className="relative flex min-h-0 flex-1 flex-col md:flex-row">
        <div className="flex min-h-0 w-full flex-1 flex-col border-b bg-secondary/40 md:w-[380px] md:min-w-[280px] md:max-w-[40%] md:flex-none md:shrink-0 md:border-r md:border-b-0">
          <NewsFeed
            state={feed.state}
            selectedId={selectedId}
            onSelect={setPickedId}
            onRetry={feed.retry}
          />
        </div>
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          <InsightPanel selected={selected} state={detailState} onRetry={detail.retry} />
        </div>
        {chatOpen ? (
          <ChatPanel
            id={CHAT_PANEL_ID}
            turns={agentChat.turns}
            busy={agentChat.busy}
            sources={detailData?.insight.sources ?? []}
            idle={agentChat.idle}
            onAsk={agentChat.ask}
            onRetry={agentChat.retry}
            onClose={() => setChatOpen(false)}
          />
        ) : null}
      </main>
    </div>
  );
}
