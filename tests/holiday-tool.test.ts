/**
 * Друге джерело (живий API свят) — без мережі: fetch підроблено.
 * Перевіряє: формат відповіді, помилку мережі як результат, кеш, дату лише з виданих.
 */
import { beforeEach, describe, expect, it } from 'vitest';

import { clearHolidayCache, createHolidayTool, type Fetch } from '../src/gift/holiday-tool';
import { adviceSchemaFor } from '../src/gift/schema';

const UA_2026 = [
  { date: '2026-01-01', localName: 'Новий рік', name: "New Year's Day" },
  { date: '2026-12-25', localName: 'Різдво Христове', name: 'Christmas Day' },
];

function fakeFetch(status = 200, body: unknown = UA_2026): Fetch & { urls: string[] } {
  const f = (async (url: string) => {
    f.urls.push(url);
    return new Response(JSON.stringify(body), { status });
  }) as Fetch & { urls: string[] };
  f.urls = [];
  return f;
}

beforeEach(() => clearHolidayCache());

describe('holiday_dates', () => {
  it('ходить лише на date.nager.at і повертає дати з ref', async () => {
    const f = fakeFetch();
    const h = createHolidayTool({ fetch: f, now: () => new Date('2026-12-02') });
    const r = await h.tool.run({ country: 'UA' });
    expect(r.outcome).toBe('ok');
    expect(f.urls).toEqual(['https://date.nager.at/api/v3/PublicHolidays/2026/UA']);
    expect(r.content).toContain('[UA-2026-12-25] 2026-12-25 — Різдво Христове');
    expect(h.served.has('UA-2026-12-25')).toBe(true);
  });

  it('недоступний API — помилка повертається моделі як результат, а не виняток', async () => {
    const h = createHolidayTool({ fetch: fakeFetch(503, {}) });
    const r = await h.tool.run({ country: 'UA', year: 2026 });
    expect(r.outcome).toBe('error');
    expect(r.content).toContain('HTTP 503');
    expect(h.served.size).toBe(0);
  });

  it('невалідний код країни відхиляється ще до мережі', async () => {
    const f = fakeFetch();
    const r = await createHolidayTool({ fetch: f }).tool.run({ country: 'ukraine' });
    expect(r.outcome).toBe('error');
    expect(f.urls).toHaveLength(0);
  });

  it('повторний запит тієї ж країни й року береться з кешу', async () => {
    const f = fakeFetch();
    await createHolidayTool({ fetch: f }).tool.run({ country: 'UA', year: 2026 });
    await createHolidayTool({ fetch: f }).tool.run({ country: 'UA', year: 2026 });
    expect(f.urls).toHaveLength(1);
  });
});

describe('схема: дати й уточнення', () => {
  const base = { refused: false, summary: 'Порада на Різдво.', ideas: [{ title: 'Солодощі', why: 'На Різдво дарують солодощі.', cite: ['christmas#0000'] }], avoid: [] };

  it('дата, якої інструмент не повертав, — помилка схеми', () => {
    const v = { ...base, dates: [{ ref: 'UA-2026-12-25', holiday: 'Різдво' }] };
    expect(adviceSchemaFor(new Set(['christmas#0000']), new Set()).safeParse(v).success).toBe(false);
    expect(adviceSchemaFor(new Set(['christmas#0000']), new Set(['UA-2026-12-25'])).safeParse(v).success).toBe(true);
  });

  it('clarify — лише питання, без ідей', () => {
    const ask = { refused: false, summary: 'Уточніть нагоду.', ideas: [], avoid: [], clarify: { question: 'З якої нагоди подарунок?', options: ['День народження', 'Різдво', '8 Березня'] } };
    expect(adviceSchemaFor(new Set()).safeParse(ask).success).toBe(true);
    expect(adviceSchemaFor(new Set(['christmas#0000'])).safeParse({ ...base, clarify: ask.clarify }).success).toBe(false);
  });
});
