/**
 * Гібридний пошук: топ-20 за косинусом + топ-20 за BM25 → RRF → топ-K.
 * Перенесено з Лаб. 2 (src/rag/search.ts); зміна — власний cosine замість пакета `ai`.
 */
import { buildBm25, searchBm25, type Bm25Index } from './bm25';
import type { Embedder } from './embed';
import { rrf, RRF_K } from './rrf';
import type { IndexedChunk, IndexFile } from './store';

export const DEPTH = 20; // скільки беремо з кожної гілки ДО злиття

export interface Hit {
  readonly chunk: IndexedChunk;
  readonly rrf: number;
  readonly cosine: number;
  readonly rankVector: number | null;
  readonly rankWords: number | null;
}

export function cosine(a: readonly number[], b: readonly number[]): number {
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    const x = a[i] ?? 0;
    const y = b[i] ?? 0;
    dot += x * y;
    na += x * x;
    nb += y * y;
  }
  return na === 0 || nb === 0 ? 0 : dot / Math.sqrt(na * nb);
}

export function bm25From(index: IndexFile): Bm25Index {
  return buildBm25(index.chunks.map((c) => ({ id: c.id, text: c.text })));
}

export async function hybridSearch(
  index: IndexFile,
  words: Bm25Index,
  embedder: Embedder,
  query: string,
  topK = 5,
): Promise<Hit[]> {
  const qv = await embedder.embedQuery(query);
  const vector = index.chunks
    .map((c) => ({ id: c.id, cos: cosine(qv, c.vector) }))
    .sort((a, b) => b.cos - a.cos || a.id.localeCompare(b.id));
  const vectorList = vector.slice(0, DEPTH).map((x) => x.id);
  const wordList = searchBm25(words, query, DEPTH).map((x) => x.id);
  const byId = new Map(index.chunks.map((c) => [c.id, c]));
  const cosines = new Map(vector.map((x) => [x.id, x.cos]));
  const rank = (list: readonly string[], id: string): number | null => {
    const i = list.indexOf(id);
    return i < 0 ? null : i + 1;
  };
  return rrf([vectorList, wordList], RRF_K)
    .slice(0, topK)
    .map(({ id, score }) => {
      const chunk = byId.get(id);
      if (chunk === undefined) throw new Error(`RRF повернув невідомий фрагмент ${id}`);
      return { chunk, rrf: score, cosine: cosines.get(id) ?? 0, rankVector: rank(vectorList, id), rankWords: rank(wordList, id) };
    });
}
