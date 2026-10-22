// Выбранный клиент хранится в адресе (?client=SYN_2) и дублируется в localStorage,
// чтобы после захода на «/» без параметра вернуться к последнему выбору.

const KEY = "selected-client";
const listeners = new Set<() => void>();

export function subscribeClient(listener: () => void): () => void {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

/** Сохранённый клиент; на сервере и без хранилища — пустая строка. */
export function savedClientSnapshot(): string {
  if (typeof window === "undefined") return "";
  try {
    return localStorage.getItem(KEY) ?? "";
  } catch {
    return "";
  }
}

export function saveClient(clientId: string): void {
  try {
    if (localStorage.getItem(KEY) === clientId) return;
    localStorage.setItem(KEY, clientId);
    listeners.forEach((listener) => listener());
  } catch {
    // Приватный режим: выбор живёт только в адресе.
  }
}
