"use client";

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ChatPanel } from "@/components/chat/ChatPanel";
import { HomeScreen } from "@/components/home/HomeScreen";
import { InsightPanel } from "@/components/insight/InsightPanel";
import { ClientSwitcher } from "@/components/layout/ClientSwitcher";
import { Sidebar } from "@/components/layout/Sidebar";
import {
  saveClient,
  savedClientSnapshot,
  subscribeClient,
} from "@/components/layout/client-storage";
import { NewsFeed } from "@/components/news/NewsFeed";
import { getClients, getInsight, getInsights } from "@/lib/api";
import type { MockMode } from "@/lib/mock-mode";
import { useAgentChat } from "@/lib/use-agent-chat";
import { useAsyncData } from "@/lib/use-async-data";

const CHAT_PANEL_ID = "agent-chat-panel";

export function Workspace({
  clientId: defaultClientId,
  mockMode = null,
}: {
  /** Клиент по умолчанию, если в адресе и localStorage выбора нет. */
  clientId: string;
  mockMode?: MockMode | null;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  // Экран живёт в адресе: / — главная, /?view=feed — лента, /?news=<id> — инсайт.
  // Прямая ссылка и «Назад» браузера работают сами, остальные параметры
  // (например ?mock=, ?client=) сохраняем.
  const pickedId = searchParams.get("news") || undefined;
  const screen = pickedId ? "insight" : searchParams.get("view") === "feed" ? "feed" : "home";

  // Клиент: ?client= в адресе, иначе последний выбор из localStorage, иначе по умолчанию.
  const clients = useMemo(() => getClients(), []);
  const savedClient = useSyncExternalStore(subscribeClient, savedClientSnapshot, () => "");
  const urlClient = searchParams.get("client") ?? "";
  const isKnown = useCallback(
    (id: string) => clients.some((c) => c.client_id === id),
    [clients],
  );
  const clientId = isKnown(urlClient) ? urlClient : defaultClientId;
  const needsRestore =
    !isKnown(urlClient) && isKnown(savedClient) && savedClient !== defaultClientId;

  // Зашли без ?client=, а выбор уже был — дописываем его в адрес.
  useEffect(() => {
    if (!needsRestore) return;
    const params = new URLSearchParams(searchParams.toString());
    params.set("client", savedClient);
    router.replace(`?${params.toString()}`, { scroll: false });
  }, [needsRestore, savedClient, searchParams, router]);

  // Клиент пришёл из адреса (прямая ссылка) — запоминаем его.
  useEffect(() => {
    if (isKnown(urlClient)) saveClient(urlClient);
  }, [isKnown, urlClient]);

  const navigate = useCallback(
    (target: { news?: string; feed?: boolean; client?: string }) => {
      const params = new URLSearchParams(searchParams.toString());
      if (target.client) params.set("client", target.client);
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
  // Новость одного клиента не подходит другому: с инсайта уходим в ленту.
  const switchClient = useCallback(
    (id: string) => {
      saveClient(id);
      navigate({ client: id, feed: screen !== "home" });
    },
    [navigate, screen],
  );

  const feed = useAsyncData(
    useCallback(() => getInsights(clientId, mockMode), [clientId, mockMode]),
  );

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
  const agentChat = useAgentChat(mockMode, detailId, detailData);
  // Имя компании берём из client_context разбора; пока его нет — из списка клиентов.
  const loadedName = detailData?.insight.client_context.company_name;
  const loadedClient = detailData?.insight.client_context.client_id;
  const [names, setNames] = useState<Record<string, string>>({});
  if (loadedName && loadedClient && names[loadedClient] !== loadedName) {
    setNames({ ...names, [loadedClient]: loadedName });
  }
  const listName = clients.find((c) => c.client_id === clientId)?.company_name;
  const companyName = names[clientId] ?? (listName !== clientId ? listName : undefined);

  // Пока лента грузится, карточку тоже показываем как загрузку.
  const detailState =
    feed.state.status === "loading" ? { status: "loading" as const } : detail.state;

  return (
    <div className="flex h-full flex-col gap-2 bg-page p-3 max-[640px]:gap-1.5 max-[640px]:p-2 md:flex-row md:gap-5 md:p-5">
      <Sidebar
        chatOpen={chatOpen}
        chatPanelId={CHAT_PANEL_ID}
        onToggleChat={() => setChatOpen((open) => !open)}
        active={screen === "home" ? "home" : "insights"}
        onOpenHome={openHome}
        onOpenFeed={openFeed}
        onOpenCheck={() => router.push(`/check?client=${encodeURIComponent(clientId)}`)}
      />
      <main className="relative flex min-h-0 min-w-0 flex-1 gap-5">
        <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-3 max-[640px]:gap-1.5">
          <ClientSwitcher clients={clients} value={clientId} onChange={switchClient} />
          {/* key: при смене экрана или клиента прокрутка начинается сверху */}
          <div
            key={`${clientId}:${pickedId ?? screen}`}
            className="@container min-h-0 min-w-0 flex-1 overflow-y-auto"
          >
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
                clientId={clientId}
                onSelect={openNews}
                onRetry={feed.retry}
              />
            ) : (
              <HomeScreen
                state={feed.state}
                companyName={companyName}
                onOpenFeed={openFeed}
                onOpenInsight={openNews}
                onOpenCheck={() => router.push(`/check?client=${encodeURIComponent(clientId)}`)}
                onRetry={feed.retry}
              />
            )}
          </div>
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
