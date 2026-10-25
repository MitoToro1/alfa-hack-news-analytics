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

В `ui/src/app/layout.tsx` подключены шрифты Geist и Geist Mono через `next/font/google`.
Отдельного пакета этих шрифтов в `ui/node_modules` нет, поля `license` для них в метаданных нет. Лицензия: не указана.

В `ui/src` и `ui/public` отдельный набор иконок не подключён. Файлы `ui/public/*.svg` в интерфейсе не используются.
