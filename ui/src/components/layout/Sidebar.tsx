import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface SidebarProps {
  chatOpen: boolean;
  chatPanelId: string;
  onToggleChat: () => void;
  /** Клик по активному пункту «Инсайты недели» возвращает в ленту. */
  onOpenFeed: () => void;
}

const NAV_ITEM =
  "shrink-0 whitespace-nowrap rounded-xl px-3.5 py-2.5 text-left text-sm font-medium text-foreground";

// Пока работает только «Инсайты недели», остальные пункты некликабельные.
const DISABLED_ITEMS = ["Главная", "Платежи", "Кредиты и гарантии"];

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
export function Sidebar({ chatOpen, chatPanelId, onToggleChat, onOpenFeed }: SidebarProps) {
  const agent = { chatOpen, chatPanelId, onToggleChat };
  return (
    <aside className="flex shrink-0 flex-col gap-2 rounded-panel bg-card p-3 md:w-60 md:gap-6 md:px-5 md:py-6">
      <div className="flex items-center justify-between gap-3 md:px-1">
        <div className="text-xl font-bold text-alfa-red">Альфа-Бизнес</div>
        <AgentButton {...agent} className="md:hidden" />
      </div>

      <nav
        aria-label="Разделы"
        className="-mx-1 flex gap-1 overflow-x-auto px-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden md:mx-0 md:flex-col md:overflow-visible md:px-0"
      >
        {DISABLED_ITEMS.map((label) => (
          <button key={label} type="button" disabled className={cn(NAV_ITEM, "cursor-default")}>
            {label}
          </button>
        ))}
        <button
          type="button"
          aria-current="page"
          onClick={onOpenFeed}
          className={cn(NAV_ITEM, "bg-alfa-red-soft text-alfa-red")}
        >
          Инсайты недели
        </button>
        <button type="button" disabled className={cn(NAV_ITEM, "cursor-default")}>
          Что мы о вас знаем
        </button>
      </nav>

      <AgentButton {...agent} className="mt-auto hidden md:inline-flex" />
    </aside>
  );
}
