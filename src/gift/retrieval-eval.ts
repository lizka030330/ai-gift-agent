/**
 * Число компонента «гібридний RAG»: recall@K на рівні документів — чи є кожен must_cite
 * серед документів топ-K фрагментів. Три варіанти: гібрид (RRF), лише BM25, лише вектор.
 * Чиста функція над готовими списками — тестується без мережі.
 */
import { docOf } from './eval';

export type Variant = 'hybrid' | 'bm25' | 'vector';

export function recallAtK(mustCite: readonly string[], chunkIds: readonly string[], k: number): boolean {
  const docs = new Set(chunkIds.slice(0, k).map(docOf));
  return mustCite.every((d) => docs.has(d));
}
