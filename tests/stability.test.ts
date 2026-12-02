import { describe, expect, it } from 'vitest';

import { passK, perQuery, spread } from '../src/gift/stability';

describe('стійкість оцінки', () => {
  it('spread: середнє, sd за n−1, межі', () => {
    expect(spread([0.885, 0.846, 0.885])).toEqual({ mean: 0.872, sd: 0.023, min: 0.846, max: 0.885 });
    expect(spread([0.5])).toMatchObject({ mean: 0.5, sd: 0 });
  });

  it('perQuery рахує проходи й позначки; pass@k ≥ pass^k', () => {
    const runs = [
      [{ id: 'a', hit: true, answerable: true }, { id: 'b', hit: true, answerable: false }],
      [{ id: 'a', hit: false, answerable: true }, { id: 'b', hit: true, answerable: false }],
      [{ id: 'a', hit: false, answerable: true }, { id: 'b', hit: true, answerable: false }],
    ];
    const pq = perQuery(runs);
    expect(pq[0]).toMatchObject({ id: 'a', passes: 1, marks: '✓✗✗', kind: 'answerable' });
    expect(passK(pq, 'answerable')).toEqual({ n: 1, passAtK: 1, passAllK: 0 });
    expect(passK(pq, 'unanswerable')).toEqual({ n: 1, passAtK: 1, passAllK: 1 });
  });

  it('запит, якого нема в одному з прогонів, — помилка, а не тихий пропуск', () => {
    expect(() => perQuery([[{ id: 'a', hit: true, answerable: true }], []])).toThrow(/відсутній/);
  });
});
