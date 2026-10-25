import type { Source } from "@/types/insight";
import { clientProfileTitle } from "@/utils/client-label";
import { displaySourceTitle } from "@/utils/display-text";

/** Одинаковые подписи источников схлопываются в первую запись. Номера [n] — уже новые. */
export interface VisibleSources {
  items: Source[];
  /** Старый номер с 1 → новый номер с 1. */
  renumber(oldNumber: number): number | null;
  /** id любой копии → id оставшейся записи. */
  canonicalId(id: string): string | null;
  /** id любой копии → новый номер с 1. */
  numberForId(id: string): number | null;
}

export function visibleSources(sources: Source[]): VisibleSources {
  const items: Source[] = [];
  const idToNew = new Map<string, number>();
  const idToCanonical = new Map<string, string>();
  const keyToNew = new Map<string, number>();

  sources.forEach((source) => {
    const profile = clientProfileTitle(source);
    const key = (profile ?? displaySourceTitle(source)).trim().toLowerCase();
    const existing = keyToNew.get(key);
    if (existing) {
      idToNew.set(source.id, existing);
      idToCanonical.set(source.id, items[existing - 1].id);
      return;
    }
    items.push(source);
    const number = items.length;
    keyToNew.set(key, number);
    idToNew.set(source.id, number);
    idToCanonical.set(source.id, source.id);
  });

  return {
    items,
    renumber(oldNumber: number) {
      const source = sources[oldNumber - 1];
      if (!source) return null;
      return idToNew.get(source.id) ?? null;
    },
    canonicalId(id: string) {
      return idToCanonical.get(id) ?? null;
    },
    numberForId(id: string) {
      return idToNew.get(id) ?? null;
    },
  };
}
