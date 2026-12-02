/**
 * POST /api/transcribe — тіло: сирі байти аудіо, Content-Type: audio/webm | audio/mp4 | …
 * Межа недовіреного входу №2: медіатип і розмір перевіряються ДО читання в модель
 * (за Content-Length) і ще раз після (за фактичною довжиною). Відповідь: {status, text} або помилка з кодом.
 */
import { priceUsd } from '../../../src/cost';
import { CHAT } from '../../../src/gift/config';
import { clientIp, guard } from '../../../src/gift/guard';
import { baseMime, checkAudio, MAX_AUDIO_BYTES, transcribe } from '../../../src/gift/transcribe';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 40;

export async function POST(req: Request): Promise<Response> {
  const mime = baseMime(req.headers.get('content-type'));
  const declared = Number(req.headers.get('content-length') ?? '0');
  const early = checkAudio(mime, Number.isFinite(declared) && declared > 0 ? declared : MAX_AUDIO_BYTES);
  if (early !== null && early.status !== 'too_small') return Response.json(early, { status: early.code });

  const verdict = guard.check(clientIp(req.headers));
  if (!verdict.ok) return Response.json({ status: 'limited', reason: verdict.reason, message: verdict.message }, { status: verdict.status });

  const audio = new Uint8Array(await req.arrayBuffer());
  const r = await transcribe(audio, mime).catch((error: unknown) => ({
    status: 'error' as const,
    code: 503 as const,
    message: error instanceof Error ? error.message : String(error),
  }));
  if (r.status !== 'ok') return Response.json(r, { status: r.code });
  guard.spend(priceUsd(CHAT, r.usage));
  return Response.json({ status: 'ok', text: r.text, bytes: r.bytes, mime: r.mime });
}
