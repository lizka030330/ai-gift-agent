/**
 * POST /api/gift  { "request": "подарунок колезі на Різдво" }
 * Межа недовіреного входу: текст із форми. Перевіряється довжина (adviseGift),
 * далі він іде моделі лише як ДАНІ запиту (системні правила — окремо).
 */
import { z } from 'zod';

import { adviseGift } from '../../../src/gift/advise';
import { geminiChatModel, loadRuntime } from '../../../src/gift/runtime';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const Body = z.object({ request: z.string() }).strict();

export async function POST(req: Request): Promise<Response> {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ status: 'bad_input', message: 'Очікую JSON {"request": "..."}' }, { status: 400 });

  let deps;
  try {
    const { index, embedder } = loadRuntime();
    deps = { model: geminiChatModel(), index, embedder, session: `web-${Date.now()}` };
  } catch (error) {
    return Response.json({ status: 'error', message: error instanceof Error ? error.message : String(error) }, { status: 503 });
  }

  const result = await adviseGift(parsed.data.request, deps);
  const code = result.status === 'ok' ? 200 : result.status === 'bad_input' ? 400 : result.status === 'budget' ? 422 : 502;
  return Response.json(result, { status: code });
}
