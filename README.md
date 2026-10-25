# Alfa Hack — новостная аналитика для МСБ

## О продукте

## Агент

## Запуск

### Docker

```bash
git clone https://github.com/MitoToro1/alfa-hack-news-analytics.git
cd alfa-hack-news-analytics
cp .env.example backend/.env
```

В `backend/.env` впишите `LLM_API_KEY`. Затем:

```bash
docker compose up --build
```

Интерфейс: http://localhost:3000  
API: http://localhost:8000/health

Без ключа проект запускается, лента и 12 готовых разборов берутся из кэша; генерация новых разборов, чат и /check без ключа вернут ошибку.

### Без Docker

Backend (Python 3.11–3.12):

```bash
cd backend
python -m venv .venv
```

Активировать окружение (Windows PowerShell: `.venv\Scripts\Activate.ps1`, macOS/Linux: `source .venv/bin/activate`), затем:

```bash
pip install -r requirements.txt
uvicorn main:app --port 8000
```

Frontend (Node 20+), в другом терминале:

```bash
cd ui
npm ci
NEXT_PUBLIC_API_URL=http://localhost:8000 npm run build
npm start
```

Для Windows PowerShell: `$env:NEXT_PUBLIC_API_URL="http://localhost:8000"; npm run build`

Открыть http://localhost:3000.
