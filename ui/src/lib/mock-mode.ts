// Проверка состояний без бэка: /?mock=loading | error | empty.
// Работает только на моках (когда NEXT_PUBLIC_API_URL пустой).

export type MockMode = "loading" | "error" | "empty";

export function parseMockMode(
  value: string | string[] | undefined,
): MockMode | null {
  const raw = Array.isArray(value) ? value[0] : value;
  if (raw === "loading" || raw === "error" || raw === "empty") return raw;
  return null;
}

/** null — режим не задан, отдаём обычные данные. */
export function applyMockMode<T>(mode: MockMode | null, empty: T): Promise<T> | null {
  if (mode === "loading") return new Promise(() => {});
  if (mode === "error") return Promise.reject(new Error("mock error"));
  if (mode === "empty") return Promise.resolve(empty);
  return null;
}
