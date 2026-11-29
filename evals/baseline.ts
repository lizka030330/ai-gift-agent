/**
 * Базовий варіант: лише BM25 по тих самих фрагментах, топ-3 документи, без моделі й агента.
 * «Цитує» ці 3 документи; «відмовляє», лише якщо BM25 не знайшов жодного слова.
 * Безкоштовний і без мережі: npx tsx evals/baseline.ts
 */
import { readFileSync } from 'node:fs';

import { searchBm25 } from '../src/rag/bm25';
import { bm25From } from '../src/rag/search';
import type { IndexFile } from '../src/rag/store';
import { docOf, scoreRow, type EvalQuery, type EvalRow } from '../src/gift/eval';

export function baselineRows(index: IndexFile, queries: readonly EvalQuery[]): EvalRow[] {
  const words = bm25From(index);
  return queries.map((q) => {
    const docs: string[] = [];
    for (const h of searchBm25(words, q.query, 50)) {
      const d = docOf(h.id);
      if (h.score > 0 && !docs.includes(d)) docs.push(d);
      if (docs.length === 3) break;
    }
    return scoreRow(q, 'ok', docs.length === 0, docs);
  });
}

export function readQueries(path = 'evals/queries.jsonl'): EvalQuery[] {
  return readFileSync(path, 'utf8').split('\n').filter((l) => l.trim() !== '').map((l) => JSON.parse(l) as EvalQuery);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const index = JSON.parse(readFileSync('data/index.json', 'utf8')) as IndexFile;
  const rows = baselineRows(index, readQueries());
  for (const r of rows) console.log(r.id, r.hit ? '✓' : '✗', r.citedDocs.join(','));
}
