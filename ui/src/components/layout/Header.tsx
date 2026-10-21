import { Button } from "@/components/ui/button";

interface HeaderProps {
  /** Название компании из client_context карточки; нет — клиент не определён. */
  companyName?: string;
  chatOpen: boolean;
  chatPanelId: string;
  onToggleChat: () => void;
}

export function Header({
  companyName,
  chatOpen,
  chatPanelId,
  onToggleChat,
}: HeaderProps) {
  return (
    <header className="flex h-16 shrink-0 items-center justify-between border-b bg-background px-6">
      <div className="flex items-center gap-3">
        <div
          aria-hidden
          className="flex size-9 items-center justify-center rounded-md bg-alfa-red text-lg font-bold text-primary-foreground"
        >
          А
        </div>
        <div className="leading-tight">
          <div className="text-base font-semibold">Альфа-Бизнес</div>
          <div className="text-xs text-muted-foreground">
            Новостная аналитика
          </div>
        </div>
      </div>

      <div className="flex items-center gap-4">
        <div className="text-right leading-tight">
          <div className="text-xs text-muted-foreground">Клиент</div>
          <div className="text-sm font-medium">
            {companyName ?? "Клиент не выбран"}
          </div>
        </div>
        <Button
          size="sm"
          variant={chatOpen ? "outline" : "default"}
          aria-expanded={chatOpen}
          aria-controls={chatPanelId}
          onClick={onToggleChat}
        >
          Спросить агента
        </Button>
      </div>
    </header>
  );
}
