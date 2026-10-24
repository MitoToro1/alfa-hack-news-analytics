import type { Impact, InsightStatus } from "@/types/insight";
import { cleanDisplayText } from "@/utils/display-text";

function cleanNote(warning: string): string {
  if (/^\s*в корпусе цми/i.test(warning)) return "Прямой аналитики банка по теме нет.";
  let text = cleanDisplayText(warning);
  text = text.replace(/\b[a-z]+(?:\.[a-z][a-z0-9_]*)+\b/g, "");
  text = text.replace(/\b[a-z]+_[a-z0-9_]*\b/g, "");
  text = text.replace(
    /(?:^|\s)(?:в|на|по|из|для|с|к|о)\s+(?=не(?:\s|[,.;:—-]|$))/gi,
    " ",
  );
  text = text
    .replace(/\(\s*\)/g, "")
    .replace(/\s+([,.;:])/g, "$1")
    .replace(/:\s*(?=[,.)])/g, "")
    .replace(/\s{2,}/g, " ")
    .replace(/^(?:и|а|но)\s+/i, "")
    .replace(/^[\s,;:.\-—]+/, "")
    .trim();
  text = text.replace(/не рассчитан(?=\s*:)/gi, "не рассчитано");
  text = text.replace(/эффект([^.:]*?)не рассчитано/gi, "эффект$1не рассчитан");
  text = text.replace(/^([а-яё])/, (letter) => letter.toUpperCase());
  return /[а-яё]/i.test(text) ? text : "";
}

const BANK_PLACEHOLDER = "Прямой аналитики банка по теме нет.";

function noteLines(warnings: string[]): string[] {
  const notes = warnings
    .filter((warning) => !/галлюцинац/i.test(warning))
    .map(cleanNote)
    .filter(Boolean);
  const hasDirectReview = notes.some((note) => /отсутствует прямой разбор/i.test(note));
  if (!hasDirectReview) return notes;
  return notes.filter((note) => note !== BANK_PLACEHOLDER);
}

function humanSummary(warnings: string[], impact?: Impact): string | null {
  const blob = warnings.join("\n").toLowerCase();
  const parts: string[] = [];
  const noBank =
    /bank_perspective|bank_analytics|no_analytics/.test(blob) ||
    (/аналитик\w* банка/.test(blob) && /отсутств|не заполнен|нет/.test(blob));
  const amountReady = impact?.needs_data === false && typeof impact.amount_rub === "number";
  const noData =
    !amountReady &&
    (/needs_data/.test(blob) || /не хватает данных|недостаточно данных/.test(blob));
  if (noBank) parts.push("нет аналитики банка по теме");
  if (noData) parts.push("не хватает данных для расчёта");
  if (parts.length > 0) return `Разбор неполный: ${parts.join(" / ")}`;
  if (noteLines(warnings).length === 0) return null;
  return "Разбор неполный";
}

function NoteList({ notes }: { notes: string[] }) {
  if (notes.length === 0) return null;
  return (
    <ul className="mt-2 flex flex-col gap-1 text-sm">
      {notes.map((note, index) => (
        <li key={index}>{note}</li>
      ))}
    </ul>
  );
}

/** Жёлтая плашка — только если разбор не ok и после чистки осталась причина. При ok — нейтральные примечания. */
export function WarningsBanner({
  warnings,
  status,
  impact,
}: {
  warnings: string[];
  status: InsightStatus;
  /** Если сумма уже посчитана, не пишем «не хватает данных для расчёта». */
  impact?: Impact;
}) {
  const notes = noteLines(warnings);
  if (status === "ok") {
    if (notes.length === 0) return null;
    return (
      <section className="rounded-card bg-card p-5">
        <h2 className="text-base font-semibold">Примечания агента</h2>
        <NoteList notes={notes} />
      </section>
    );
  }

  const summary = humanSummary(warnings, impact);
  if (!summary) return null;

  return (
    <div
      role="status"
      className="rounded-card border border-importance-medium/50 bg-importance-medium/10 p-4 text-sm"
    >
      {status === "error" ? <p>При подготовке разбора возникла ошибка.</p> : null}
      <p>{summary}</p>
      <NoteList notes={notes} />
    </div>
  );
}
