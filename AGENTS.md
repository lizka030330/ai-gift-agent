# AGENTS.md

Порадник подарунків за традиціями (курсова): Next.js-лендінг + агент, що
відповідає лише з `corpus/` з цитатами. Специфікація — `docs/specs/gift-advisor.md`.

## Стек

- TypeScript strict, Next.js App Router, Vitest, zod 4, Node ≥ 22.12, npm.
- Моделі — Gemini через REST: чат `gemini-3.5-flash-lite` (OpenAI-сумісний
  endpoint), ембединги `gemini-embedding-2@768`. Константи — лише в `src/gift/config.ts`.
- Деплой — Vercel; `data/index.json` підтягується через `outputFileTracingIncludes`.

## Команди

- Перед «готово» обов'язково: `npm test && npm run typecheck && npm run lint`.
- `npm run build` — його запускає CI; ламається, якщо серверний код читає індекс при імпорті.
- Індекс: `npx tsx --env-file=.env.local scripts/build-index.ts` — платний, запускає людина.
- Наскрізний прогін: `npx tsx --env-file=.env.local scripts/ask.ts "<запит>"`.

## Межі

- `.env`, `.env.local` не читати й не редагувати; ключі вводить людина.
- Тести без мережі: модель і ембедер — фейки (`fakeEmbedder`, скриптові моделі).
- `data/index.json` руками не редагувати — тільки через `build-index.ts`.
- `docs/traces/` — сирі траси, не переписувати заднім числом.
- Коміти, push, зміна залежностей, будь-які платні виклики — лише за запитом людини.

## Домовленості

- Нова поведінка — спершу правка специфікації, потім код і тест.
- Модулі, перенесені з `Lab-1-Agent`, змінювати з записом у `docs/decisions.md`.
- Відповідь моделі показується людині лише після `adviceSchemaFor(served)`.
- Без імен, email і груп у файлах репозиторію.
- Повідомлення комітів — `тип: що змінилось` українською, без атрибуції.
