# Архітектура

Вузли — назви модулів у репозиторії.

```mermaid
flowchart LR
  page["app/page.tsx + app/gift-form.tsx"] -->|POST {request}| route["app/api/gift/route.ts"]
  ask["scripts/ask.ts"] --> advise
  evalrun["evals/run.ts"] --> advise
  route --> runtime["src/gift/runtime.ts"]
  route --> advise["src/gift/advise.ts"]
  advise --> loop["src/agent/loop.ts"]
  loop --> adapters["src/agent/adapters.ts"]
  adapters -->|Chat Completions| gemini[("Gemini gemini-3.5-flash-lite")]
  loop --> tools["src/agent/tools.ts"]
  tools --> stool["src/gift/search-tool.ts"]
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

1. `route.ts` перевіряє тіло (zod strict), `advise.ts` — довжину 5–500 символів.
2. `loop.ts` викликає модель з системним промптом і JSON-схемою `GiftAdvice`.
3. Модель викликає `search_traditions` → `search.ts`: топ-20 косинус + топ-20 BM25 → RRF k=60 → топ-5.
   Видані id фрагментів запам'ятовуються в `served`.
4. Фінальний текст моделі парситься `adviceSchemaFor(served)`. Невалідно → помилка йде
   моделі як наступний крок. Ліміти: 5 кроків, 40 000 токенів.
5. `advise.ts` додає до цитат заголовок, розділ, URL і уривок — це бачить людина.
