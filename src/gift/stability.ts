/**
 * Стійкість оцінки: кілька прогонів того самого коду на тому самому наборі.
 * Модель недетермінована — одне число з одного прогону може бути випадковим (q-17: ✓, ✗, ✗).
 *   pass@k  — запит пройшов хоча б в одному з k прогонів (чи вміє система взагалі);
 *   pass^k  — пройшов у всіх k (чи можна на неї покластися).
 * Чисті функції — тестуються без мережі (tests/stability.test.ts).
 */
export interface RunRow {
  readonly id: string;
  readonly hit: boolean;
  readonly answerable: boolean;
  readonly expectsClarify?: boolean;
}

export interface Spread {
  readonly mean: number;
  readonly sd: number;
  readonly min: number;
  readonly max: number;
}

const r3 = (x: number): number => Math.round(x * 1000) / 1000;

/** Середнє, вибіркове стандартне відхилення (n−1), мінімум і максимум. */
export function spread(xs: readonly number[]): Spread {
  if (xs.length === 0) return { mean: 0, sd: 0, min: 0, max: 0 };
  const mean = xs.reduce((a, b) => a + b, 0) / xs.length;
  const sd = xs.length < 2 ? 0 : Math.sqrt(xs.reduce((a, x) => a + (x - mean) ** 2, 0) / (xs.length - 1));
  return { mean: r3(mean), sd: r3(sd), min: r3(Math.min(...xs)), max: r3(Math.max(...xs)) };
}

export interface PerQuery {
  readonly id: string;
  readonly kind: 'answerable' | 'unanswerable' | 'clarify';
  readonly passes: number;
  readonly runs: number;
  /** ✓✗✓ — по прогонах у порядку. */
  readonly marks: string;
}

/** Для кожного запиту — скільки разів пройшов. Запит має бути в усіх прогонах. */
export function perQuery(runs: readonly (readonly RunRow[])[]): PerQuery[] {
  const first = runs[0] ?? [];
  return first.map((row) => {
    const marks = runs.map((rs) => {
      const r = rs.find((x) => x.id === row.id);
      if (r === undefined) throw new Error(`запит ${row.id} відсутній в одному з прогонів`);
      return r.hit;
    });
    const kind = row.expectsClarify ? 'clarify' : row.answerable ? 'answerable' : 'unanswerable';
    return { id: row.id, kind, passes: marks.filter(Boolean).length, runs: runs.length, marks: marks.map((m) => (m ? '✓' : '✗')).join('') };
  });
}

/** pass@k і pass^k за типом запитів. */
export function passK(rows: readonly PerQuery[], kind: PerQuery['kind']): { readonly n: number; readonly passAtK: number; readonly passAllK: number } {
  const xs = rows.filter((r) => r.kind === kind);
  const n = xs.length;
  return {
    n,
    passAtK: n === 0 ? 0 : r3(xs.filter((r) => r.passes > 0).length / n),
    passAllK: n === 0 ? 0 : r3(xs.filter((r) => r.passes === r.runs).length / n),
  };
}
