import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface SidebarProps {
  chatOpen: boolean;
  chatPanelId: string;
  onToggleChat: () => void;
  /** Какой раздел сейчас открыт: главная или «Инсайты недели» (лента и инсайт). */
  active: "home" | "insights";
  onOpenHome: () => void;
  onOpenFeed: () => void;
}

const NAV_ITEM =
  "shrink-0 whitespace-nowrap rounded-xl px-3.5 py-2.5 text-left text-sm font-medium text-foreground";
const NAV_ACTIVE = "bg-alfa-red-soft text-alfa-red";

// Пока работают только «Главная» и «Инсайты недели», остальные пункты некликабельные.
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
}: SidebarProps) {
  const agent = { chatOpen, chatPanelId, onToggleChat };
  return (
    <aside className="flex shrink-0 flex-col gap-2 rounded-panel bg-card p-3 md:w-60 md:gap-6 md:px-5 md:py-6">
      <div className="flex items-center justify-between gap-3 md:px-1">
        <div className="text-xl font-bold text-alfa-red">Альфа-Бизнес</div>
        <AgentButton {...agent} className="md:hidden" />
      </div>

      <nav
        aria-label="Разделы"
        className="-mx-1 flex flex-wrap gap-1 px-1 md:mx-0 md:flex-col md:flex-nowrap md:px-0"
      >
        <button
          type="button"
          aria-current={active === "home" ? "page" : undefined}
          onClick={onOpenHome}
          className={cn(NAV_ITEM, active === "home" && NAV_ACTIVE)}
        >
          Главная
        </button>
        <DisabledItem label="Платежи" />
        <DisabledItem label="Кредиты и гарантии" />
        <button
          type="button"
          aria-current={active === "insights" ? "page" : undefined}
          onClick={onOpenFeed}
          className={cn(NAV_ITEM, active === "insights" && NAV_ACTIVE)}
        >
          Инсайты недели
        </button>
        <DisabledItem label="Что мы о вас знаем" />
      </nav>

      <AgentButton {...agent} className="mt-auto hidden md:inline-flex" />
    </aside>
  );
}
