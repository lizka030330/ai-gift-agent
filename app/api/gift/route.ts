/**
 * POST /api/gift  { "request": "подарунок колезі на Різдво", "stream"?: true }
 * Межа недовіреного входу: текст із форми. Перевіряється довжина (adviseGift),
 * далі він іде моделі лише як ДАНІ запиту (системні правила — окремо).
 *
 * Перед агентом — захист публічного деплою (src/gift/guard.ts): вимикач, ліміт з IP, денна стеля.
 * stream: true → відповідь NDJSON: рядки {"type":"event",...} з живими кроками, останній —
 * {"type":"result","code":200,"result":{...}}. Без stream — звичайний JSON, як раніше.
 */
import { z } from 'zod';

import { priceUsd } from '../../../src/cost';
import { adviseGift, type AdviceEvent, type AdviceResult } from '../../../src/gift/advise';
import { CHAT } from '../../../src/gift/config';
import { clientIp, guard } from '../../../src/gift/guard';
import { geminiChatModel, loadRuntime } from '../../../src/gift/runtime';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const Body = z.object({ request: z.string(), stream: z.boolean().optional() }).strict();

const codeOf = (r: AdviceResult): number => (r.status === 'ok' ? 200 : r.status === 'bad_input' ? 400 : r.status === 'budget' ? 422 : 502);

export async function POST(req: Request): Promise<Response> {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ status: 'bad_input', message: 'Очікую JSON {"request": "..."}' }, { status: 400 });

  const verdict = guard.check(clientIp(req.headers));
  if (!verdict.ok) return Response.json({ status: 'limited', reason: verdict.reason, message: verdict.message }, { status: verdict.status });

  let deps;
  try {
    const { index, embedder } = loadRuntime();
    deps = { model: geminiChatModel(), index, embedder, session: `web-${Date.now()}` };
  } catch (error) {
    return Response.json({ status: 'error', message: error instanceof Error ? error.message : String(error) }, { status: 503 });
  }

  const finish = (r: AdviceResult): AdviceResult => {
    if (r.status === 'ok' || r.status === 'budget') guard.spend(priceUsd(CHAT, r.usage));
    return r;
  };

  if (parsed.data.stream !== true) {
    const result = finish(await adviseGift(parsed.data.request, deps));
    return Response.json(result, { status: codeOf(result) });
  }

  const enc = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (obj: unknown): void => controller.enqueue(enc.encode(`${JSON.stringify(obj)}\n`));
      const result = finish(await adviseGift(parsed.data.request, { ...deps, onEvent: (event: AdviceEvent) => send({ type: 'event', event }) }));
      send({ type: 'result', code: codeOf(result), result });
      controller.close();
    },
  });
  return new Response(body, { headers: { 'content-type': 'application/x-ndjson; charset=utf-8', 'cache-control': 'no-store' } });
}
