/** Понятные ошибки для пользователя: заголовок, причина, что делать. */
export interface FriendlyError {
  title: string;
  message: string;
  hint: string;
}

export class ApiError extends Error implements FriendlyError {
  title: string;
  hint: string;
  status: number | null;

  constructor(info: FriendlyError, status: number | null = null) {
    super(info.message);
    this.name = "ApiError";
    this.title = info.title;
    this.hint = info.hint;
    this.status = status;
  }
}

const HAS_CYRILLIC = /[а-яё]/i;

/** detail от сервера показываем, только если это русская фраза, а не техника. */
export function serverDetail(payload: unknown): string | null {
  if (!payload || typeof payload !== "object") return null;
  const detail = (payload as { detail?: unknown }).detail;
  if (typeof detail !== "string") return null;
  const text = detail.trim();
  if (!text || text.length > 300 || !HAS_CYRILLIC.test(text)) return null;
  if (/agent error|traceback|exception/i.test(text)) return null;
  return text;
}

export function describeHttpError(status: number, detail: string | null): FriendlyError {
  if (status === 422) {
    return {
      title: "Проверьте введённые данные",
      message: detail ?? "Сервер не принял заголовок или текст новости.",
      hint: "Исправьте поля формы и отправьте ещё раз.",
    };
  }
  if (status === 404) {
    return {
      title: "Не найдено",
      message: detail ?? "Такого клиента или разбора нет на сервере.",
      hint: "Выберите клиента из списка или вернитесь в ленту.",
    };
  }
  if (status === 429) {
    return {
      title: "Лимит проверок на сегодня исчерпан",
      message: "Дневной бюджет на работу модели закончился.",
      hint: "Попробуйте завтра или откройте готовые разборы в ленте.",
    };
  }
  if (status === 504) {
    return TIMEOUT_ERROR;
  }
  if (status >= 500) {
    return {
      title: "Сервер временно недоступен",
      message: "Во время разбора на сервере произошла ошибка.",
      hint: "Подождите минуту и нажмите «Повторить». Готовые разборы в ленте доступны.",
    };
  }
  return {
    title: "Не удалось выполнить запрос",
    message: detail ?? `Сервер ответил с кодом ${status}.`,
    hint: "Попробуйте ещё раз чуть позже.",
  };
}

export const TIMEOUT_ERROR: FriendlyError = {
  title: "Разбор занял слишком много времени",
  message: "Модель не успела ответить за отведённое время.",
  hint: "Нажмите «Повторить». Если повторится, сократите текст новости.",
};

export const OFFLINE_ERROR: FriendlyError = {
  title: "Нет связи с сервером",
  message: "Не удалось подключиться к серверу агента: нет интернета или сервер выключен.",
  hint: "Проверьте подключение и нажмите «Повторить».",
};

export const UNKNOWN_ERROR: FriendlyError = {
  title: "Не удалось проверить новость",
  message: "Произошла непредвиденная ошибка.",
  hint: "Попробуйте ещё раз. Если не поможет, обновите страницу.",
};

export function toFriendly(error: unknown): FriendlyError {
  if (error instanceof ApiError) return { title: error.title, message: error.message, hint: error.hint };
  if (error instanceof Error && error.message) {
    return { ...UNKNOWN_ERROR, message: error.message };
  }
  return UNKNOWN_ERROR;
}
