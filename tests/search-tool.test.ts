/**
 * Злиття видач: пошук за формулюванням агента + пошук за дослівним запитом (діагностика q-03).
 * Без мережі: Hit-и зібрано вручну, перевіряється лише порядок і склад.
 */
import { describe, expect, it } from 'vitest';

import type { Hit } from '../src/rag/search';
import { fuseHits } from '../src/gift/search-tool';

const hit = (id: string): Hit => ({
  chunk: { id, docId: id.split('#')[0] ?? id, heading: '', text: id, start: 0, end: 1, vector: [] },
  rrf: 0,
  cosine: 0,
  rankVector: null,
  rankWords: null,
});
const ids = (hits: readonly Hit[]): string[] => hits.map((h) => h.chunk.id);

describe('fuseHits', () => {
  it('фрагмент із дослівного запиту, якого агент не знайшов, потрапляє у видачу', () => {
    const own = ['st-nicholas#0002', 'st-nicholas#0011', 'st-nicholas-day#0013', 'st-nicholas-day#0012', 'st-nicholas-day#0004'].map(hit);
    const asked = ['st-nicholas#0002', 'santa-claus#0004', 'st-nicholas-day#0012', 'st-nicholas-day#0015', 'st-nicholas-day#0016'].map(hit);
    const fused = ids(fuseHits(own, asked, 5));
    expect(fused).toContain('santa-claus#0004');
    expect(fused).toHaveLength(5);
  });

  it('фрагмент, що є в обох списках, іде першим', () => {
    const fused = ids(fuseHits(['a#1', 'b#1'].map(hit), ['c#1', 'b#1'].map(hit), 3));
    expect(fused[0]).toBe('b#1');
  });

  it('не дублює фрагменти й поважає topK', () => {
    const fused = ids(fuseHits(['a#1', 'b#1', 'c#1'].map(hit), ['a#1', 'b#1', 'd#1'].map(hit), 2));
    expect(fused).toEqual(['a#1', 'b#1']);
  });
});
