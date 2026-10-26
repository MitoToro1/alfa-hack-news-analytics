# Сторонние компоненты

Прямые зависимости проекта. Лицензии взяты из метаданных установленных пакетов.
Версии Python сверены с `pip show` в `backend/.venv`. Версии JavaScript взяты из `ui/package-lock.json`, лицензии — из поля `license` в `ui/node_modules/<пакет>/package.json`.
Транзитивные зависимости в таблицы не входят. Если лицензию нельзя прочитать из метаданных, в таблице стоит «не указана».

## Backend

| Пакет | Версия | Лицензия | Ссылка |
| --- | --- | --- | --- |
| fastapi | 0.162.0 | MIT | https://github.com/fastapi/fastapi |
| uvicorn | 0.54.0 | BSD-3-Clause | https://github.com/Kludex/uvicorn |
| pydantic | 2.14.1 | MIT | https://github.com/pydantic/pydantic |
| python-dotenv | 1.2.4 | BSD-3-Clause | https://github.com/theskumar/python-dotenv |
| httpx | 0.28.1 | BSD-3-Clause | https://github.com/encode/httpx |
| pytest | 9.1.1 | MIT | https://github.com/pytest-dev/pytest |

`uvicorn` в `backend/requirements.txt` указан как `uvicorn[standard]==0.54.0`. В таблице — сам пакет `uvicorn`.

## Frontend

Прямые `dependencies` и `devDependencies` из `ui/package.json`.

| Пакет | Версия | Лицензия | Ссылка |
| --- | --- | --- | --- |
| @base-ui/react | 1.9.0 | MIT | https://github.com/mui/base-ui |
| class-variance-authority | 0.7.1 | Apache-2.0 | https://github.com/joe-bell/cva |
| cn | 0.5.0 | MIT | https://github.com/shadcn-ui/cn |
| lucide-react | 1.61.0 | ISC | https://github.com/lucide-icons/lucide |
| next | 16.4.2 | MIT | https://github.com/vercel/next.js |
| react | 19.3.0 | MIT | https://github.com/react/react |
| react-dom | 19.3.0 | MIT | https://github.com/react/react |
| tw-animate-css | 1.4.0 | MIT | https://github.com/Wombosvideo/tw-animate-css |
| @tailwindcss/turbopack | 4.3.3 | MIT | https://github.com/tailwindlabs/tailwindcss |
| shadcn | 4.22.1 | MIT | https://github.com/shadcn-ui/ui |
| @types/node | 20.19.43 | MIT | https://github.com/DefinitelyTyped/DefinitelyTyped |
| @types/react | 19.3.0 | MIT | https://github.com/DefinitelyTyped/DefinitelyTyped |
| @types/react-dom | 19.3.0 | MIT | https://github.com/DefinitelyTyped/DefinitelyTyped |
| eslint | 9.39.5 | MIT | https://github.com/eslint/eslint |
| eslint-config-next | 16.4.2 | MIT | https://github.com/vercel/next.js |
| tailwindcss | 4.3.3 | MIT | https://github.com/tailwindlabs/tailwindcss |
| typescript | 5.9.3 | Apache-2.0 | https://github.com/microsoft/TypeScript |

## Шрифты

В `ui/src/app/layout.tsx` подключены Geist и Geist Mono через `next/font/google` (наборы `latin` и `cyrillic`). Отдельного npm-пакета нет: Next.js скачивает шрифты при сборке и раздаёт их вместе с приложением.

| Шрифт | Автор | Лицензия | Ссылка |
| --- | --- | --- | --- |
| Geist | Vercel | SIL Open Font License 1.1 | https://github.com/vercel/geist-font |
| Geist Mono | Vercel | SIL Open Font License 1.1 | https://github.com/vercel/geist-font |

## Языковые модели

Используются только модели из списка, разрешённого кейсом (Приложение 3). Модель для каждого шага задаётся в `backend/.env`; значения по умолчанию — в `backend/agent/llm_real.py` и `.env.example`.

| Модель | Идентификатор в API | Где используется |
| --- | --- | --- |
| Gemma 4 26B A4B | `google/gemma-4-26b-a4b-it` | планирование, оценка релевантности, самопроверка (critic), чат |
| DeepSeek-V4.1-Flash | `deepseek/deepseek-v4.1-flash` | генерация разбора (interpret) |

Остальные модели из списка кейса (GLM-5.3-Flash, Qwen3.6 35B A3B, Kimi-K2.6) указаны только в таблице цен `backend/agent/budget.py` и по умолчанию не вызываются.

## Сервис доступа к моделям

| Сервис | Как используется | Условия |
| --- | --- | --- |
| LLM API организаторов хакатона (OpenAI-совместимый, адрес — `LLM_BASE_URL` в `.env.example`) | HTTP-запросы `chat/completions` из `backend/agent/llm_real.py` | Общий ключ участника, выданный на время хакатона; дневной лимит 500 ₽ по условиям кейса. Ключ в репозиторий не входит |

## Данные

| Данные | Источник | Как используются | Условия |
| --- | --- | --- | --- |
| Структура профиля клиента и платежей | Датасет кейса (Приложение 1: `df_Uid_data_hack.csv`, `df_Fid_Uid_link_hack.csv`) | Поля профиля (`SYNTHETIC_U`, `MAINOKVED_*`, `CL_PRODUCT_*`, `FTS_*`, `REVENUE_COMPANY` и др.) и платежей (`PAYER`, `BENEFICIARY`, `PAY_AMT`, `PAY_CNT`) повторены в `backend/mock_data/companies.json` и `payments.json` | Данные обезличены и предоставлены только для решения кейса. Записи `SYN_1`–`SYN_3` и суммы портфелей — синтетика команды |
| Аналитические материалы Центра макроэкономических исследований Альфа-Банка | Материалы кейса (Приложение 2) | Краткие выжимки 4 материалов в `backend/mock_data/analytics.json`; источник позиции банка в разборах | Предоставлены организаторами для решения кейса; права принадлежат Альфа-Банку |
| Демонстрационные новости | Составлены командой по мотивам публичных событий | `backend/mock_data/news.json` (6 новостей); первоисточник не задан, настоящего адреса в данных нет | Синтетика команды |
| Готовые разборы | Сгенерированы агентом проекта | `backend/evals/insights/` (12 файлов) — кэш для запуска без ключа | Синтетика команды |
| RSS-лента Интерфакса | Интерфакс, https://www.interfax.ru/rss.asp | `backend/ingest/rss_parser.py`: заголовки, краткие описания и ссылки на свежие новости для демонстрации парсера | Берутся только заголовок, краткое описание и ссылка; полный текст не копируется. Права на материалы принадлежат издателю |
| RSS-лента ТАСС | ТАСС, https://tass.ru/rss/v2.xml | `backend/ingest/rss_parser.py`: заголовки, краткие описания и ссылки на свежие новости для демонстрации парсера | Берутся только заголовок, краткое описание и ссылка; полный текст не копируется. Права на материалы принадлежат издателю |

## Смоделированные интеграции

| Интеграция в продукте | Чем заменена в прототипе |
| --- | --- |
| Профиль клиента, продукты, контрагенты из систем банка | `backend/mock_data/companies.json`, `payments.json` (`backend/tools/company.py`) |
| Поток внешних новостей | `backend/mock_data/news.json` и ручной ввод на странице `/check` (`backend/tools/news.py`) |
| База аналитики ЦМИ / RAG | `backend/mock_data/analytics.json`, поиск по ключевым словам (`backend/tools/analytics.py`) |
| Хранилище разборов | кэш в памяти backend, прогрев из `backend/evals/insights/` |
| Сбор обратной связи | `localStorage` браузера (`ui/src/components/feedback/save-feedback.ts`), на сервер не отправляется |
| Авторизация и выбор клиента в Альфа-Бизнесе | переключатель клиента в UI, без авторизации; демо-пользователь «Анна» |

