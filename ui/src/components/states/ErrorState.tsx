import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface ErrorStateProps {
  /** Короткий заголовок ошибки: что случилось. */
  title?: string;
  /** Причина простыми словами. */
  message: string;
  /** Что делать пользователю. */
  hint?: string;
  onRetry?: () => void;
  className?: string;
}

export function ErrorState({ title, message, hint, onRetry, className }: ErrorStateProps) {
  return (
    <div role="alert" className={cn("flex flex-col items-start gap-2", className)}>
      {title ? <p className="text-base font-semibold text-foreground">{title}</p> : null}
      <p className="text-sm text-muted-foreground">{message}</p>
      {hint ? <p className="text-sm text-muted-foreground">{hint}</p> : null}
      {onRetry ? (
        <Button type="button" variant="outline" size="sm" onClick={onRetry} className="mt-1">
          Повторить
        </Button>
      ) : null}
    </div>
  );
}
