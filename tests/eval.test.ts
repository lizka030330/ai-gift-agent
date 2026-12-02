import { describe, expect, it } from 'vitest';

import { clarifyStats, docOf, scoreRow, summarize, type EvalQuery } from '../src/gift/eval';
import { recallAtK } from '../src/gift/retrieval-eval';

const q = (must: string[]): EvalQuery => ({ id: 'x', query: 'q', must_cite: must, tags: [], origin: 't' });

describe('оцінка', () => {
  it('docOf бере id документа з id фрагмента', () => {
    expect(docOf('christmas#0003')).toBe('christmas');
  });

  it('влучання — лише коли процитовано всі must_cite', () => {
    expect(scoreRow(q(['a', 'b']), 'ok', false, ['a']).hit).toBe(false);
    expect(scoreRow(q(['a', 'b']), 'ok', false, ['a', 'b', 'c']).hit).toBe(true);
  });

  it('відмова на відповідне питання — промах; на позакорпусне — влучання', () => {
    expect(scoreRow(q(['a']), 'ok', true, []).hit).toBe(false);
    expect(scoreRow(q([]), 'ok', true, []).hit).toBe(true);
    expect(scoreRow(q([]), 'ok', false, ['a']).hit).toBe(false);
  });

  it('збій моделі ніколи не рахується влучанням', () => {
    expect(scoreRow(q([]), 'error', false, []).hit).toBe(false);
  });

  it('summarize рахує частки окремо', () => {
    const s = summarize([
      scoreRow(q(['a']), 'ok', false, ['a']),
      scoreRow(q(['a']), 'ok', true, []),
      scoreRow(q([]), 'ok', true, []),
      scoreRow(q([]), 'budget', false, []),
    ]);
    expect(s).toEqual({ answerable: 2, citeHitRate: 0.5, unanswerable: 2, correctRefusalRate: 0.5, falseRefusals: 1, failures: 1 });
  });
});

describe('уточнення (clarify)', () => {
  const c: EvalQuery = { id: 'c', query: 'подарунок мамі', must_cite: [], tags: ['clarify'], origin: 't' };
  it('на розмитому запиті влучання — лише уточнення; на звичайному уточнення — промах', () => {
    expect(scoreRow(c, 'ok', false, [], true).hit).toBe(true);
    expect(scoreRow(c, 'ok', true, [], false).hit).toBe(false);
    expect(scoreRow(q(['a']), 'ok', false, [], true).hit).toBe(false);
  });
  it('clarify-запити не входять у відмови, а зайві уточнення рахуються окремо', () => {
    const rows = [scoreRow(c, 'ok', false, [], true), scoreRow(q([]), 'ok', true, []), scoreRow(q(['a']), 'ok', false, [], true)];
    expect(summarize(rows).unanswerable).toBe(1);
    expect(clarifyStats(rows)).toEqual({ clarify: 1, clarifyRate: 1, unneededClarify: 1 });
  });
});

describe('recall@K пошуку', () => {
  it('враховує лише перші K фрагментів і всі must_cite', () => {
    const ids = ['a#0001', 'b#0002', 'a#0003', 'c#0001'];
    expect(recallAtK(['a', 'b'], ids, 2)).toBe(true);
    expect(recallAtK(['c'], ids, 3)).toBe(false);
    expect(recallAtK(['c'], ids, 4)).toBe(true);
  });
});
