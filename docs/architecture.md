# Архітектура

Вузли — назви модулів у репозиторії.

```mermaid
flowchart LR
  page["app/page.tsx + app/gift-form.tsx"] -->|"POST {request, stream} → NDJSON подій"| route["app/api/gift/route.ts"]
  route --> guard["src/gift/guard.ts"]
  page -->|"POST audio/wav ≤ 2 МБ"| troute["app/api/transcribe/route.ts"]
  troute --> guard
  troute --> transcribe["src/gift/transcribe.ts"]
  transcribe -->|generateContent inline_data| gemini
  health["app/api/health/route.ts"] --> guard
  health --> runtime
  ask["scripts/ask.ts"] --> advise
  evalrun["evals/run.ts"] --> advise
  route --> runtime["src/gift/runtime.ts"]
  route --> advise["src/gift/advise.ts"]
  advise --> loop["src/agent/loop.ts"]
  loop --> adapters["src/agent/adapters.ts"]
  adapters -->|Chat Completions| gemini[("Gemini gemini-3.5-flash-lite")]
  loop --> tools["src/agent/tools.ts"]
  tools --> stool["src/gift/search-tool.ts"]
  tools --> htool["src/gift/holiday-tool.ts"]
  htool -->|HTTPS, тайм-аут 5 с| nager[("Nager.Date API date.nager.at")]
  stool --> search["src/rag/search.ts"]
  search --> bm25["src/rag/bm25.ts"]
  search --> rrf["src/rag/rrf.ts"]
  search --> embed["src/rag/embed.ts"]
  embed -->|embedContent| gemb[("Gemini gemini-embedding-2")]
  search --> index[("data/index.json")]
  advise --> schema["src/gift/schema.ts"]
  build["scripts/build-index.ts"] --> chunk["src/rag/chunk.ts"]
  build --> embed
  build --> store["src/rag/store.ts"]
  store --> index
  corpus[("corpus/*.md")] --> build
```

## Потік одного запиту

1. `route.ts` перевіряє тіло (zod strict); `guard.ts` — вимикач, ліміт з IP, денну стелю (429/503);
   `advise.ts` — довжину 5–500 символів.
2. `loop.ts` викликає модель з системним промптом і JSON-схемою `GiftAdvice`.
3. Модель викликає `search_traditions` → `search.ts`: топ-20 косинус + топ-20 BM25 → RRF k=60 → топ-5
   (за формулюванням агента і за дослівним запитом, злиті ще раз RRF — D7). Видані id фрагментів
   запам'ятовуються в `served`. Для календарного свята модель може викликати `holiday_dates`
   (живий API, D8); видані дати — у `servedDates`. Якщо нагоду не названо — відповідь `clarify` без пошуку.
4. Фінальний текст моделі парситься `adviceSchemaFor(served, servedDates)`. Невалідно → помилка йде
   моделі як наступний крок. Ліміти: 6 кроків, 40 000 токенів. Кожен крок і виклик інструмента
   стає подією для сайту (`onEvent`, D10).
5. `advise.ts` додає до цитат заголовок, розділ, URL і уривок — це бачить людина.

## Межі недовіреного входу

| Вхід | Звідки | Що перевіряє | Де |
|---|---|---|---|
| текст запиту | форма сайту | zod strict, 5–500 символів; моделі йде лише як дані | `route.ts`, `advise.ts` |
| аудіо запиту | мікрофон у браузері | медіатип (7 дозволених), 1 КБ–2 МБ, 413/415/422 до моделі | `transcribe/route.ts`, `transcribe.ts` |
| частота й витрати | будь-хто в інтернеті | 8 запитів з IP / 10 хв, денна стеля, вимикач | `guard.ts` |
| відповідь моделі | Gemini | схема, цитати лише видані, дати лише видані | `schema.ts` |
| відповідь API свят | date.nager.at | zod-схема списку, тайм-аут, помилка → результат моделі | `holiday-tool.ts` |
