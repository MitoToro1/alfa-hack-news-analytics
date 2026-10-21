"use client";

import { useCallback, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ChatPanel } from "@/components/chat/ChatPanel";
import { HomeScreen } from "@/components/home/HomeScreen";
import { InsightPanel } from "@/components/insight/InsightPanel";
import { Sidebar } from "@/components/layout/Sidebar";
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
  const router = useRouter();
  const searchParams = useSearchParams();
  // Экран живёт в адресе: / — главная, /?view=feed — лента, /?news=<id> — инсайт.
  // Прямая ссылка и «Назад» браузера работают сами, остальные параметры
  // (например ?mock=) сохраняем.
  const pickedId = searchParams.get("news") || undefined;
  const screen = pickedId ? "insight" : searchParams.get("view") === "feed" ? "feed" : "home";

  const navigate = useCallback(
    (target: { news?: string; feed?: boolean }) => {
      const params = new URLSearchParams(searchParams.toString());
      params.delete("news");
      params.delete("view");
      if (target.news) params.set("news", target.news);
      else if (target.feed) params.set("view", "feed");
      const query = params.toString();
      router.push(query ? `?${query}` : "/", { scroll: false });
    },
    [router, searchParams],
  );
  const openHome = useCallback(() => navigate({}), [navigate]);
  const openFeed = useCallback(() => navigate({ feed: true }), [navigate]);
  const openNews = useCallback((id: string) => navigate({ news: id }), [navigate]);

  const feed = useAsyncData(
    useCallback(() => getInsights(clientId, mockMode), [clientId, mockMode]),
  );
  const agentChat = useAgentChat(mockMode);

  // Чат по умолчанию свёрнут.
  const [chatOpen, setChatOpen] = useState(false);

  const items = feed.state.status === "ok" ? feed.state.data : [];
  const selected = pickedId
    ? items.find((i) => i.insight_id === pickedId)
    : undefined;

  // Разбор грузим и для ленты (первая новость): из него берём название компании.
  const detailId = pickedId ?? items[0]?.insight_id;
  const detail = useAsyncData(
    useCallback(
      () => getInsight(clientId, detailId, mockMode),
      [clientId, detailId, mockMode],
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
    <div className="flex h-full flex-col gap-3 bg-page p-3 md:flex-row md:gap-5 md:p-5">
      <Sidebar
        chatOpen={chatOpen}
        chatPanelId={CHAT_PANEL_ID}
        onToggleChat={() => setChatOpen((open) => !open)}
        active={screen === "home" ? "home" : "insights"}
        onOpenHome={openHome}
        onOpenFeed={openFeed}
      />
      <main className="relative flex min-h-0 min-w-0 flex-1 gap-5">
        {/* key: при смене экрана прокрутка начинается сверху */}
        <div key={pickedId ?? screen} className="@container min-h-0 min-w-0 flex-1 overflow-y-auto">
          {screen === "insight" ? (
            <InsightPanel
              selected={selected}
              companyName={companyName}
              state={detailState}
              onRetry={detail.retry}
              onBack={openFeed}
            />
          ) : screen === "feed" ? (
            <NewsFeed
              state={feed.state}
              companyName={companyName}
              onSelect={openNews}
              onRetry={feed.retry}
            />
          ) : (
            <HomeScreen
              state={feed.state}
              companyName={companyName}
              onOpenFeed={openFeed}
              onOpenInsight={openNews}
              onRetry={feed.retry}
            />
          )}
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
