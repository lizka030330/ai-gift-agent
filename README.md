# Що подарувати? — порадник подарунків за традиціями

**Живий сайт:** https://ai-gift-agent-wine.vercel.app · стан: [`/api/health`](https://ai-gift-agent-wine.vercel.app/api/health)

Курсова робота з курсу «Агентна інженерія».

## Задача

Людина одним реченням пише, кому і з якої нагоди потрібен подарунок. Агент
шукає у 25 статтях української Вікіпедії про свята й обряди, що доречно
дарувати і чого уникати. Відповідь — до трьох ідей і до трьох застережень,
кожне з цитатою на фрагмент статті й посиланням на джерело, плюс 2–3 конкретні
ідеї моделі, чесно позначені «без джерела». Для календарних свят агент сам
дізнається офіційну дату з живого API Nager.Date (друге джерело, не Вікіпедія).
Якщо нагоду не названо — уточнює кнопками; якщо в корпусі нема відповіді — не
вигадує цитат, а так і каже.

## Межі

1. Ідеї з цитатами — тільки з корпусу (`corpus/`, CC BY-SA 4.0); 2–3 загальні ідеї моделі
   показуються окремо з позначкою «без джерела». Без магазинів, цін і брендів.
2. Вхід — лише текст 5–500 символів; персональні дані не потрібні й не зберігаються.
3. Не більше 6 кроків агента і 40 000 токенів на запит (`src/gift/config.ts`).

## Критерій успіху

Частка запитів набору `evals/queries.jsonl`, у яких очікуване джерело є серед
процитованих, — вища, ніж у базового варіанта, а частка правильних відмов на
позакорпусних запитах ≥ 0,8. Поточні числа — у [`docs/results.md`](docs/results.md).

**Базовий варіант:** лише BM25, топ-3 документи, без моделі й агента
(`evals/baseline.ts`).

## Компоненти

| Компонент | Де | Роль |
|---|---|---|
| Структурований вивід + виклик інструментів | `src/gift/schema.ts`, `src/gift/search-tool.ts`, `src/gift/holiday-tool.ts`, `src/agent/tools.ts` | схема `GiftAdvice` (ідеї, дати, уточнення); інструменти `search_traditions` і `holiday_dates`; перевірка цитат і дат |
| Власний агентний цикл | `src/agent/loop.ts`, `src/gift/advise.ts` | ліміт кроків, бюджет токенів, повтор при невалідній відповіді |
| Гібридний RAG | `src/rag/`, `scripts/build-index.ts` | BM25 + вектор, RRF k=60, цитати з id фрагментів |
| Мультимодальна обробка (4-й, додатково) | `src/gift/transcribe.ts`, `app/api/transcribe/route.ts` | голосовий запит → текст (WAV/MP3/OGG/FLAC ≤ 2 МБ), озвучка поради; `evals/voice.ts` |

Пояснювальна записка — [`docs/zapyska.md`](docs/zapyska.md).
Схема — [`docs/architecture.md`](docs/architecture.md), специфікація —
[`docs/specs/gift-advisor.md`](docs/specs/gift-advisor.md).

## Запуск

```bash
npm install
cp .env.example .env.local   # вписати GEMINI_API_KEY у .env.local
npx tsx --env-file=.env.local scripts/build-index.ts   # лише якщо змінився corpus/
npm run dev                  # http://localhost:3000
npm run ask -- "подарунок колезі на Різдво"   # живий прогін, ~3 с
npm run eval                 # оцінка, 34 запити, ~2 хв, ≈ $0,10
npm test && npm run typecheck && npm run lint
```

Модель — `gemini-3.5-flash-lite`, ембединги — `gemini-embedding-2` (платний
ключ, див. [`docs/decisions.md`](docs/decisions.md) і [`docs/cost.md`](docs/cost.md)).

## Деплой (Vercel)

1. vercel.com → Add New → Project → імпортувати цей репозиторій (налаштування Next.js за замовчуванням).
2. Settings → Environment Variables: `GEMINI_API_KEY` (вводить власниця, у репозиторій не потрапляє),
   за бажанням `GIFT_DAILY_USD` (денна стеля, за замовчуванням 1) і `GIFT_AGENT_ENABLED=false` — вимикач.
3. Після деплою: `/api/health` має повернути `"ready": true` (перевірено 02.12.2026: `ready: true`, `chunks: 464`, стеля $1).

Захист публічного сайту — `src/gift/guard.ts` (D9): 8 запитів з IP за 10 хв, денна стеля, вимикач.
