import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface SidebarProps {
  chatOpen: boolean;
  chatPanelId: string;
  onToggleChat: () => void;
  /** Какой раздел сейчас открыт: главная или «Инсайты недели» (лента и инсайт). */
  active: "home" | "insights" | "check";
  onOpenHome: () => void;
  onOpenFeed: () => void;
  onOpenCheck: () => void;
}

const NAV_ITEM =
  "shrink-0 whitespace-nowrap rounded-xl px-3.5 py-2.5 text-left text-sm font-medium text-foreground max-[640px]:px-3 max-[640px]:py-1.5";
const NAV_ACTIVE = "bg-alfa-red-soft text-alfa-red";

// Пока работают только «Главная» и «Инсайты недели», остальные пункты некликабельные.
// Заглушки остаются в коде, на экран их не выводим.
const SHOW_STUB_NAV = false;

function DisabledItem({ label }: { label: string }) {
  return (
    <button type="button" disabled className={cn(NAV_ITEM, "cursor-default")}>
      {label}
    </button>
  );
}

function AgentButton({
  chatOpen,
  chatPanelId,
  onToggleChat,
  className,
}: Pick<SidebarProps, "chatOpen" | "chatPanelId" | "onToggleChat"> & {
  className?: string;
}) {
  return (
    <Button
      size="lg"
      variant={chatOpen ? "outline" : "default"}
      aria-expanded={chatOpen}
      aria-controls={chatPanelId}
      onClick={onToggleChat}
      className={cn("rounded-xl px-4", className)}
    >
      Спросить агента
    </Button>
  );
}

/** Белое боковое меню. На узком экране превращается в верхнюю полосу. */
export function Sidebar({
  chatOpen,
  chatPanelId,
  onToggleChat,
  active,
  onOpenHome,
  onOpenFeed,
  onOpenCheck,
}: SidebarProps) {
  const agent = { chatOpen, chatPanelId, onToggleChat };
  return (
    <aside className="flex max-h-[120px] shrink-0 flex-col gap-1.5 overflow-hidden rounded-panel bg-card p-2 md:max-h-none md:w-60 md:gap-6 md:overflow-visible md:p-0 md:px-5 md:py-6 max-[640px]:p-2 min-[641px]:max-h-none min-[641px]:gap-2 min-[641px]:p-3">
      <div className="flex items-center justify-between gap-2 md:px-1">
        <div className="text-lg font-bold text-alfa-red md:text-xl">Альфа-Бизнес</div>
        <AgentButton {...agent} className="h-8 px-3 md:hidden" />
      </div>

      <nav
        aria-label="Разделы"
        className="-mx-1 flex w-full min-w-0 flex-nowrap gap-1 overflow-x-auto px-1 md:mx-0 md:w-auto md:flex-col md:overflow-visible md:px-0 min-[641px]:flex-wrap min-[641px]:overflow-visible"
      >
        <button
          type="button"
          aria-current={active === "home" ? "page" : undefined}
          onClick={onOpenHome}
          className={cn(NAV_ITEM, active === "home" && NAV_ACTIVE)}
        >
          Главная
        </button>
        {SHOW_STUB_NAV ? <DisabledItem label="Платежи" /> : null}
        {SHOW_STUB_NAV ? <DisabledItem label="Кредиты и гарантии" /> : null}
        <button
          type="button"
          aria-current={active === "insights" ? "page" : undefined}
          onClick={onOpenFeed}
          className={cn(NAV_ITEM, active === "insights" && NAV_ACTIVE)}
        >
          Инсайты недели
        </button>
        {SHOW_STUB_NAV ? <DisabledItem label="Что мы о вас знаем" /> : null}
        <button
          type="button"
          aria-current={active === "check" ? "page" : undefined}
          onClick={onOpenCheck}
          className={cn(
            NAV_ITEM,
            "bg-alfa-red text-primary-foreground",
            active === "check" && "ring-2 ring-alfa-red ring-offset-2",
          )}
        >
          Проверить новость
        </button>
      </nav>

      <AgentButton {...agent} className="mt-auto hidden md:inline-flex" />
    </aside>
  );
}
