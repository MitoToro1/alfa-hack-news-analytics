"use client";

import { useCallback, useState } from "react";
import { ChatPanel } from "@/components/chat/ChatPanel";
import { InsightPanel } from "@/components/insight/InsightPanel";
import { Header } from "@/components/layout/Header";
import { NewsFeed } from "@/components/news/NewsFeed";
import { getChat, getInsight, getInsights } from "@/lib/api";
import { useAsyncData } from "@/lib/use-async-data";

export function Workspace({ clientId }: { clientId: string }) {
  const feed = useAsyncData(useCallback(() => getInsights(clientId), [clientId]));
  const chat = useAsyncData(getChat);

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
      <Header companyName={detailData?.insight.client_context.company_name} />
      <main className="grid min-h-0 flex-1 grid-cols-[minmax(280px,380px)_minmax(0,1fr)]">
        <div className="flex min-h-0 min-w-0 flex-col border-r bg-secondary/40">
          <NewsFeed state={feed} selectedId={selectedId} onSelect={setPickedId} />
        </div>
        <div className="flex min-h-0 min-w-0 flex-col">
          <InsightPanel selected={selected} state={detail} />
        </div>
      </main>
      <ChatPanel
        messages={chat.status === "ok" ? chat.data.messages : []}
        steps={chat.status === "ok" ? chat.data.steps : []}
        sources={detailData?.insight.sources ?? []}
      />
    </div>
  );
}
