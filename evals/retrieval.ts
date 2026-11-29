/**
 * Оцінка лише пошуку (без чат-моделі): recall@5 гібрид vs BM25 vs вектор на запитах із must_cite.
 *   npx tsx --env-file=.env.local evals/retrieval.ts
 * Платно лише ембединг запитів (~31 короткий текст). Пише evals/retrieval-report.md.
 */
import { writeFileSync } from 'node:fs';

import { TOP_K } from '../src/gift/config';
import { recallAtK, type Variant } from '../src/gift/retrieval-eval';
import { searchBm25 } from '../src/rag/bm25';
import { bm25From, cosine, hybridSearch } from '../src/rag/search';
import { loadRuntime } from '../src/gift/runtime';
import { readQueries } from './baseline';

const { index, embedder } = loadRuntime();
const words = bm25From(index);
const queries = readQueries().filter((q) => q.must_cite.length > 0);
const hits: Record<Variant, number> = { hybrid: 0, bm25: 0, vector: 0 };
const lines: string[] = [];

for (const q of queries) {
  const qv = await embedder.embedQuery(q.query);
  const lists: Record<Variant, string[]> = {
    hybrid: (await hybridSearch(index, words, embedder, q.query, TOP_K)).map((h) => h.chunk.id),
    bm25: searchBm25(words, q.query, TOP_K).map((h) => h.id),
    vector: index.chunks
      .map((c) => ({ id: c.id, cos: cosine(qv, c.vector) }))
      .sort((a, b) => b.cos - a.cos)
      .slice(0, TOP_K)
      .map((x) => x.id),
  };
  const row = (['hybrid', 'bm25', 'vector'] as const).map((v) => {
    const ok = recallAtK(q.must_cite, lists[v], TOP_K);
    if (ok) hits[v]++;
    return ok ? '✓' : '✗';
  });
  lines.push(`| ${q.id} | ${q.must_cite.join(', ')} | ${row.join(' | ')} |`);
  console.log(q.id, row.join(' '));
}

const n = queries.length;
const r = (v: Variant): string => (hits[v] / n).toFixed(3);
const report = `# Оцінка пошуку (recall@${TOP_K}, рівень документів)

Прогін: ${new Date().toISOString()} · індекс \`${index.embedder}\` · запитів із must_cite: ${n}

| Варіант | recall@${TOP_K} |
|---|---|
| Гібрид (BM25 + вектор, RRF k=60) | ${r('hybrid')} (${hits.hybrid}) |
| Лише BM25 | ${r('bm25')} (${hits.bm25}) |
| Лише вектор | ${r('vector')} (${hits.vector}) |

| id | must_cite | гібрид | BM25 | вектор |
|---|---|---|---|---|
${lines.join('\n')}
`;
writeFileSync('evals/retrieval-report.md', report);
console.log(`\nгібрид ${r('hybrid')} · BM25 ${r('bm25')} · вектор ${r('vector')}`);
