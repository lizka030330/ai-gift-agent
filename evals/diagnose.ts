/**
 * Діагностика провалів агента: що саме видає пошук на запитах, де агент не процитував потрібний документ.
 *   npx tsx --env-file=.env.local evals/diagnose.ts
 * Платно лише ембединг ~10 коротких запитів. Нічого не пише на диск, лише друкує.
 */
import { TOP_K } from '../src/gift/config';
import { loadRuntime } from '../src/gift/runtime';
import { bm25From, hybridSearch } from '../src/rag/search';
import { readQueries } from './baseline';

const FAILED = ['q-03', 'q-18', 'q-19', 'a-04', 'a-06'];
// формулювання, якими агент реально шукав у прогоні 2026-11-29T20:47 (див. evals/report.md)
const AGENT_QUERIES: Record<string, string[]> = {
  'q-03': ['Чехія Словаччина різдвяні подарунки дітям'],
  'q-18': ['Дівалі обмін подарунками рідні', 'китайський новий рік купують подарунки'],
  'q-19': ['день народження ранок дитина дарували', 'ранком дарували дитині день народження'],
  'a-04': ['Дівалі подарунки', 'Дівалі дарують обмін подарунками'],
  'a-06': ['новий рік подарунки', 'подарунок дівчині свято'],
};

const { index, embedder } = loadRuntime();
const words = bm25From(index);
const queries = readQueries().filter((q) => FAILED.includes(q.id));

for (const q of queries) {
  console.log(`\n=== ${q.id} · потрібно: ${q.must_cite.join(', ') || '—'}\n    ${q.query}`);
  for (const text of [q.query, ...(AGENT_QUERIES[q.id] ?? [])]) {
    const hits = await hybridSearch(index, words, embedder, text, TOP_K);
    console.log(`  пошук «${text}»`);
    for (const h of hits) {
      const mark = q.must_cite.some((m) => h.chunk.id.startsWith(m)) ? '✓' : ' ';
      const snippet = h.chunk.text.replace(/\s+/g, ' ').slice(0, 90);
      console.log(`   ${mark} ${h.chunk.id} (вектор №${h.rankVector ?? '—'}, слова №${h.rankWords ?? '—'}) ${snippet}…`);
    }
  }
}
