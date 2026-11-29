import { describe, expect, it } from 'vitest';

import { adviceSchemaFor, citedIds, GiftAdvice } from '../src/gift/schema';

describe('схема GiftAdvice: ідеї моделі без джерела', () => {
  it('general без cite проходить і не рахується цитатою', () => {
    const v = GiftAdvice.parse({
      refused: false,
      summary: 'Традиції Нового року плюс загальні ідеї.',
      ideas: [{ title: 'Новорічні подарунки під ялинку', why: 'У статті сказано, що на Новий рік дарують подарунки.', cite: ['new-year#0003'] }],
      avoid: [],
      general: [{ title: 'Теплий шарф', why: 'Практичний зимовий подарунок.' }],
    });
    expect(citedIds(v)).toEqual(['new-year#0003']);
    expect(adviceSchemaFor(new Set(['new-year#0003'])).safeParse(v).success).toBe(true);
  });

  it('відмова зі статей + ідеї моделі — допустимо; без general — теж (default [])', () => {
    const withGeneral = GiftAdvice.parse({ refused: true, summary: 'У статтях про хрестини нічого.', ideas: [], avoid: [], general: [{ title: 'Срібна ложечка', why: 'Поширений подарунок на хрестини.' }] });
    expect(withGeneral.general).toHaveLength(1);
    expect(GiftAdvice.parse({ refused: true, summary: 'Нема даних.', ideas: [], avoid: [] }).general).toEqual([]);
  });

  it('більше трьох загальних ідей — помилка', () => {
    const g = { title: 'Книга', why: 'Універсальний подарунок.' };
    expect(GiftAdvice.safeParse({ refused: true, summary: 'Нема даних.', ideas: [], avoid: [], general: [g, g, g, g] }).success).toBe(false);
  });
});
