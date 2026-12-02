/**
 * GET /api/health — чи готовий агент: індекс завантажено, ключ є, вимикач, витрати за день.
 * Самого ключа не показує, лише чи він заданий.
 */
import { guard } from '../../../src/gift/guard';
import { loadRuntime } from '../../../src/gift/runtime';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export function GET(): Response {
  const hasKey = Boolean(process.env.GEMINI_API_KEY?.trim() || process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim());
  let chunks = 0;
  let indexError: string | null = null;
  try {
    chunks = loadRuntime().index.chunks.length;
  } catch (error) {
    indexError = error instanceof Error ? error.message.slice(0, 200) : String(error);
  }
  const g = guard.state();
  const ready = hasKey && chunks > 0 && g.enabled;
  return Response.json({ ready, hasKey, chunks, indexError, ...g }, { status: ready ? 200 : 503 });
}
