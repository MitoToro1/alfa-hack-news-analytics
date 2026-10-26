"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ChatPanel } from "@/components/chat/ChatPanel";
import { InsightDetailView } from "@/components/insight/InsightDetailView";
import { Sidebar } from "@/components/layout/Sidebar";
import { Button } from "@/components/ui/button";
import { CheckProgress } from "@/components/check/CheckProgress";
import type { TracePlayStep } from "@/components/trace/TracePlayback";
import { createArbitraryInsight, isApiConfigured } from "@/lib/api";
import { toFriendly, type FriendlyError } from "@/lib/api-errors";
import { ErrorState } from "@/components/states/ErrorState";
import { clientPublicLabel } from "@/utils/client-label";
import { humanStepNote } from "@/utils/display-text";
import { saveClient, savedClientSnapshot, subscribeClient } from "@/components/layout/client-storage";
import { useAgentChat } from "@/lib/use-agent-chat";
import type { InsightDetail } from "@/types/insight";

const BODY_MAX = 20_000;
const TITLE_MAX = 500;
const EXAMPLE_HREF = "/?client=SYN_2&news=ins_SYN_2_news_001";
const CLIENTS = ["SYN_1", "SYN_2", "SYN_3"] as const;

function knownClient(id: string): id is (typeof CLIENTS)[number] {
  return (CLIENTS as readonly string[]).includes(id);
}

function toPlaySteps(trace: unknown): TracePlayStep[] {
  if (!Array.isArray(trace)) return [];
  const steps: TracePlayStep[] = [];
  trace.forEach((item, index) => {
    if (!item || typeof item !== "object") return;
    const step = item as Record<string, unknown>;
    const label =
      typeof step.label_ru === "string"
        ? step.label_ru
        : typeof step.state === "string"
          ? step.state
          : "";
    if (!label) return;
    const usage = step.llm_usage;
    const model =
      usage && typeof usage === "object" && typeof (usage as { model?: unknown }).model === "string"
        ? (usage as { model: string }).model
        : undefined;
    steps.push({
      index: typeof step.index === "number" ? step.index : index,
      label,
      summary: humanStepNote(typeof step.summary === "string" ? step.summary : undefined),
      durationMs: typeof step.duration_ms === "number" ? step.duration_ms : undefined,
      resultStatus: typeof step.result_status === "string" ? step.result_status : undefined,
      tools: Array.isArray(step.tools_called)
        ? step.tools_called.filter((tool): tool is string => typeof tool === "string")
        : undefined,
      model,
    });
  });
  return steps;
}

/** Форма «Проверить свою новость» и разбор, если сервер его вернул. */
export function CheckNewsScreen() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const fromUrl = searchParams.get("client") ?? "";
  const saved = useSyncExternalStore(subscribeClient, savedClientSnapshot, () => "");
  const [pickedClient, setPickedClient] = useState<string | null>(null);
  const clientId =
    pickedClient ??
    (knownClient(fromUrl) ? fromUrl : knownClient(saved) ? saved : "SYN_1");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [url, setUrl] = useState("");
  const [fieldError, setFieldError] = useState("");
  const [requestError, setRequestError] = useState<FriendlyError | null>(null);
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<{ detail: InsightDetail; steps: TracePlayStep[] } | null>(
    null,
  );
  const [chatOpen, setChatOpen] = useState(false);
  const live = isApiConfigured();

  function openHome() {
    router.push(clientId ? `/?client=${encodeURIComponent(clientId)}` : "/");
  }
  function openFeed() {
    router.push(`/?view=feed&client=${encodeURIComponent(clientId)}`);
  }

  async function submit() {
    const trimmedTitle = title.trim();
    const trimmedBody = body.trim();
    if (!trimmedTitle || !trimmedBody) {
      setFieldError(
        !trimmedTitle && !trimmedBody
          ? "Заполните заголовок и текст новости — без них агенту нечего разбирать."
          : !trimmedTitle
            ? "Добавьте заголовок новости."
            : "Добавьте текст новости — хватит пары абзацев.",
      );
      return;
    }
    if (trimmedTitle.length > TITLE_MAX) {
      setFieldError(`Заголовок длиннее ${TITLE_MAX} символов — сократите его.`);
      return;
    }
    if (trimmedBody.length > BODY_MAX) {
      setFieldError(`Текст длиннее ${BODY_MAX.toLocaleString("ru-RU")} символов — оставьте главное.`);
      return;
    }
    setFieldError("");
    if (!live) return;
    setRequestError(null);
    setPending(true);
    setResult(null);
    setChatOpen(false);
    try {
      const response = await createArbitraryInsight({
        client_id: clientId,
        title: trimmedTitle,
        body: trimmedBody,
        url: url.trim() || null,
      });
      saveClient(clientId);
      setResult({ detail: response.detail, steps: toPlaySteps(response.trace) });
    } catch (error) {
      setRequestError(toFriendly(error));
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="flex h-full flex-col gap-2 bg-page p-3 max-[640px]:gap-1.5 max-[640px]:p-2 md:flex-row md:gap-5 md:p-5">
      <Sidebar
        chatOpen={chatOpen}
        chatPanelId="check-chat"
        onToggleChat={() => setChatOpen((open) => !open)}
        active="check"
        onOpenHome={openHome}
        onOpenFeed={openFeed}
        onOpenCheck={() => undefined}
      />
      <main className="relative flex min-h-0 min-w-0 flex-1 gap-5">
        <div className="@container min-h-0 min-w-0 flex-1 overflow-y-auto">
          <section className="flex flex-col gap-4" aria-label="Проверить свою новость">
            <h1 className="text-3xl leading-tight font-bold">Проверить свою новость</h1>
            <form
              noValidate
              className="flex flex-col gap-3 rounded-card bg-card p-5"
              onSubmit={(event) => {
                event.preventDefault();
                void submit();
              }}
            >
              <label className="flex flex-col gap-1 text-sm">
                <span className="font-medium">Клиент</span>
                <select
                  value={clientId}
                  onChange={(event) => setPickedClient(event.target.value)}
                  className="h-9 w-full max-w-full rounded-full border border-border bg-card px-3"
                >
                  {CLIENTS.map((id) => (
                    <option key={id} value={id}>
                      {clientPublicLabel(id)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-1 text-sm">
                <span className="font-medium">Заголовок</span>
                <input
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  required
                  maxLength={TITLE_MAX}
                  className="h-9 rounded-lg border border-border px-3"
                />
                <span className="text-xs text-muted-foreground">
                  {title.length} / {TITLE_MAX}
                </span>
              </label>
              <label className="flex flex-col gap-1 text-sm">
                <span className="font-medium">Текст новости</span>
                <textarea
                  value={body}
                  onChange={(event) => setBody(event.target.value)}
                  required
                  rows={8}
                  maxLength={BODY_MAX}
                  className="rounded-lg border border-border px-3 py-2"
                />
                <span className="text-xs text-muted-foreground">
                  {body.length.toLocaleString("ru-RU")} / {BODY_MAX.toLocaleString("ru-RU")}
                </span>
              </label>
              <label className="flex flex-col gap-1 text-sm">
                <span className="font-medium">Ссылка, если есть</span>
                <input
                  value={url}
                  onChange={(event) => setUrl(event.target.value)}
                  type="url"
                  className="h-9 rounded-lg border border-border px-3"
                />
              </label>
              {fieldError ? (
                <p role="alert" className="text-sm text-risk">
                  {fieldError}
                </p>
              ) : null}
              {!live ? (
                <div className="rounded-lg bg-importance-medium/10 p-3 text-sm">
                  <p>Живой агент не подключён: укажите NEXT_PUBLIC_API_URL</p>
                  <Link href={EXAMPLE_HREF} className="mt-2 inline-block font-medium text-bank hover:underline">
                    Пример готового инсайта
                  </Link>
                </div>
              ) : null}
              <Button type="submit" disabled={pending || !live} className="w-fit rounded-xl">
                {pending ? "Проверяем…" : "Проверить"}
              </Button>
            </form>

            {pending ? (
              <div className="flex flex-col gap-3 rounded-card bg-card p-5" aria-live="polite">
                <p className="text-sm font-medium">
                  Агент анализирует новость — обычно 30–60 секунд, максимум около 2 минут.
                </p>
                <CheckProgress />
              </div>
            ) : null}

            {requestError ? (
              <div className="rounded-card border-l-4 border-risk bg-card p-5">
                <ErrorState
                  title={requestError.title}
                  message={requestError.message}
                  hint={requestError.hint}
                  onRetry={() => void submit()}
                />
              </div>
            ) : null}

            {result ? (
              <InsightDetailView
                detail={result.detail}
                feedbackId={result.detail.insight.insight_id}
                agentSteps={result.steps}
              />
            ) : null}
          </section>
        </div>
        {chatOpen && result ? (
          <CheckChat
            key={result.detail.insight.insight_id}
            detail={result.detail}
            onClose={() => setChatOpen(false)}
          />
        ) : null}
      </main>
    </div>
  );
}

function CheckChat({ detail, onClose }: { detail: InsightDetail; onClose: () => void }) {
  const agentChat = useAgentChat(null, detail.insight.insight_id, detail);
  return (
    <ChatPanel
      id="check-chat"
      turns={agentChat.turns}
      busy={agentChat.busy}
      sources={detail.insight.sources ?? []}
      idle={agentChat.idle}
      onAsk={agentChat.ask}
      onRetry={agentChat.retry}
      onClose={onClose}
    />
  );
}
