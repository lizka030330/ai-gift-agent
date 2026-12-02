/**
 * ДРУГЕ ДЖЕРЕЛО ДАНИХ (не Вікіпедія): живий API офіційних свят Nager.Date
 * (https://date.nager.at, безкоштовний, без ключа). Агент сам вирішує, чи кликати його:
 * коли нагода — календарне свято, він дізнається точну дату в потрібній країні цього року.
 *
 * Межі: лише один хост (жорстко в коді), тайм-аут 5 с, кеш на процес. Помилка мережі
 * не валить цикл — defineTool повертає її моделі як результат. Як і з цитатами, агент
 * може показати людині лише ту дату, яку інструмент справді повернув (served → схема).
 */
import { z } from 'zod';

import { defineTool, type AgentTool } from '../agent/tools';

export const HOLIDAY_HOST = 'https://date.nager.at';
export const HOLIDAY_SOURCE = 'Nager.Date — Public Holiday API (date.nager.at)';

export type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

export const HolidayArgs = z
  .object({
    country: z.string().regex(/^[A-Z]{2}$/, 'код країни ISO 3166-1 alpha-2, напр. UA, PL, IN').describe('код країни: UA, PL, DE, IN, CN, US…'),
    year: z.number().int().min(2020).max(2035).optional().describe('рік; за замовчуванням поточний'),
  })
  .strict();

const Holiday = z.object({ date: z.string(), localName: z.string(), name: z.string() });

/** Ідентифікатор дати, на який агент посилається у відповіді: UA-2026-12-25. */
export const dateRef = (country: string, date: string): string => `${country}-${date}`;

export interface ServedDate {
  readonly ref: string;
  readonly date: string;
  readonly localName: string;
  readonly name: string;
}

export interface HolidayTool {
  readonly tool: AgentTool;
  /** Усі дати, які інструмент видав за цей запит: ref → дата. */
  readonly served: Map<string, ServedDate>;
}

const cache = new Map<string, ServedDate[]>();

export function createHolidayTool(opts: { fetch?: Fetch; now?: () => Date } = {}): HolidayTool {
  const send = opts.fetch ?? fetch;
  const now = opts.now ?? (() => new Date());
  const served = new Map<string, ServedDate>();
  const tool = defineTool(
    'holiday_dates',
    'Офіційні державні свята країни на рік (живий API Nager.Date, не Вікіпедія). Повертає дати з ref для поля dates. Виклич, якщо нагода — календарне свято, щоб назвати точну дату.',
    HolidayArgs,
    async ({ country, year }) => {
      const y = year ?? now().getFullYear();
      const key = `${y}/${country}`;
      let list = cache.get(key);
      if (list === undefined) {
        const res = await send(`${HOLIDAY_HOST}/api/v3/PublicHolidays/${y}/${country}`, { signal: AbortSignal.timeout(5000) });
        if (res.status === 404) throw new Error(`Країну ${country} API не знає.`);
        if (!res.ok) throw new Error(`API свят недоступне (HTTP ${res.status}). Продовжуй без дат.`);
        const parsed = z.array(Holiday).safeParse(await res.json());
        if (!parsed.success) throw new Error('API свят повернуло неочікуваний формат. Продовжуй без дат.');
        list = parsed.data.map((h) => ({ ref: dateRef(country, h.date), date: h.date, localName: h.localName, name: h.name }));
        cache.set(key, list);
      }
      for (const d of list) served.set(d.ref, d);
      if (list.length === 0) return `Для ${country} у ${y} році свят не знайдено.`;
      return list.map((d) => `[${d.ref}] ${d.date} — ${d.localName} (${d.name})`).join('\n');
    },
  );
  return { tool, served };
}

/** Для тестів: очистити кеш між випадками. */
export function clearHolidayCache(): void {
  cache.clear();
}
