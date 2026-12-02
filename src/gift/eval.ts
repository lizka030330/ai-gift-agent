/**
 * Оцінка (evals/run.ts) — чисті функції підрахунку, щоб їх можна було протестувати без мережі.
 * Влучання: УСІ документи з must_cite є серед процитованих. Для запитів без must_cite
 * (позакорпусних) правильна поведінка — відмова.
 */
import type { AdviceResult } from './advise';

export interface EvalQuery {
  readonly id: string;
  readonly query: string;
  readonly must_cite: readonly string[];
  readonly tags: readonly string[];
  readonly origin: string;
}

export interface EvalRow {
  readonly id: string;
  readonly answerable: boolean;
  readonly status: string;
  readonly refused: boolean;
  readonly citedDocs: string[];
  readonly hit: boolean;
  /** Запит із теґом clarify: правильна поведінка — уточнити нагоду (D8). */
  readonly expectsClarify: boolean;
  readonly clarified: boolean;
}

const rate = (n: number, d: number): number => (d === 0 ? 0 : Math.round((n / d) * 1000) / 1000);

export const docOf = (chunkId: string): string => chunkId.split('#')[0] ?? chunkId;

export function citedDocsOf(r: AdviceResult): string[] {
  if (r.status !== 'ok') return [];
  const ids = [...r.advice.ideas, ...r.advice.avoid].flatMap((x) => x.cite);
  return [...new Set(ids.map(docOf))].sort();
}

export function scoreRow(q: EvalQuery, status: string, refused: boolean, citedDocs: readonly string[], clarified = false): EvalRow {
  const answerable = q.must_cite.length > 0;
  const expectsClarify = q.tags.includes('clarify');
  const hit = expectsClarify
    ? status === 'ok' && clarified
    : answerable
      ? status === 'ok' && !refused && !clarified && q.must_cite.every((d) => citedDocs.includes(d))
      : status === 'ok' && refused;
  return { id: q.id, answerable, status, refused, citedDocs: [...citedDocs], hit, expectsClarify, clarified };
}

/** Уточнення: частка правильних на запитах clarify і зайві уточнення на решті. */
export function clarifyStats(rows: readonly EvalRow[]): { readonly clarify: number; readonly clarifyRate: number; readonly unneededClarify: number } {
  const c = rows.filter((r) => r.expectsClarify);
  return { clarify: c.length, clarifyRate: rate(c.filter((r) => r.hit).length, c.length), unneededClarify: rows.filter((r) => !r.expectsClarify && r.clarified).length };
}

export interface Summary {
  readonly answerable: number;
  readonly citeHitRate: number;
  readonly unanswerable: number;
  readonly correctRefusalRate: number;
  readonly falseRefusals: number;
  readonly failures: number;
}


export function summarize(rows: readonly EvalRow[]): Summary {
  const a = rows.filter((r) => r.answerable && !r.expectsClarify);
  const u = rows.filter((r) => !r.answerable && !r.expectsClarify);
  return {
    answerable: a.length,
    citeHitRate: rate(a.filter((r) => r.hit).length, a.length),
    unanswerable: u.length,
    correctRefusalRate: rate(u.filter((r) => r.hit).length, u.length),
    falseRefusals: a.filter((r) => r.status === 'ok' && r.refused).length,
    failures: rows.filter((r) => r.status !== 'ok').length,
  };
}
