/**
 * Мультимодальний вхід (голос) без мережі: межі медіатипу й розміру, успіх, порожня відповідь, збій моделі.
 */
import { describe, expect, it } from 'vitest';

import { baseMime, checkAudio, MAX_AUDIO_BYTES, transcribe, wordAccuracy, type Fetch } from '../src/gift/transcribe';

const audio = (n: number): Uint8Array => new Uint8Array(n).fill(7);

function model(text: string, status = 200): Fetch & { bodies: string[] } {
  const f = (async (_url: string, init: RequestInit) => {
    f.bodies.push(String(init.body));
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }], usageMetadata: { promptTokenCount: 120, candidatesTokenCount: 12 } }), { status });
  }) as Fetch & { bodies: string[] };
  f.bodies = [];
  return f;
}

describe('межі аудіо', () => {
  it('медіатип береться без параметрів кодека', () => {
    expect(baseMime('audio/wav;codecs=1')).toBe('audio/wav');
    expect(baseMime(null)).toBe('');
  });

  it('недозволений тип → 415, завеликий → 413, порожній → 422', () => {
    expect(checkAudio('image/png', 5000)).toMatchObject({ code: 415 });
    expect(checkAudio('audio/webm', 5000)).toMatchObject({ code: 415 }); // Gemini не приймає webm — HTTP 400 у першому прогоні
    expect(checkAudio('audio/wav', MAX_AUDIO_BYTES + 1)).toMatchObject({ code: 413 });
    expect(checkAudio('audio/wav', 10)).toMatchObject({ code: 422 });
    expect(checkAudio('audio/wav', 50_000)).toBeNull();
  });

  it('при порушенні меж модель не викликається', async () => {
    const f = model('щось');
    const r = await transcribe(audio(MAX_AUDIO_BYTES + 1), 'audio/wav', { fetch: f, key: 'k' });
    expect(r.status).toBe('too_large');
    expect(f.bodies).toHaveLength(0);
  });
});

describe('транскрипція', () => {
  it('успіх: аудіо йде моделі як inline_data з медіатипом, текст і usage повертаються', async () => {
    const f = model('  подарунок колезі   на Різдво ');
    const r = await transcribe(audio(5000), 'audio/x-wav', { fetch: f, key: 'k' });
    expect(r).toMatchObject({ status: 'ok', text: 'подарунок колезі на Різдво', usage: { inputTokens: 120, outputTokens: 12 } });
    expect(f.bodies[0]).toContain('"inline_data"');
    expect(f.bodies[0]).toContain('"mime_type":"audio/wav"');
  });

  it('порожній текст → 422; HTTP-помилка моделі → 502, без винятку', async () => {
    expect(await transcribe(audio(5000), 'audio/wav', { fetch: model(''), key: 'k' })).toMatchObject({ status: 'empty', code: 422 });
    expect(await transcribe(audio(5000), 'audio/wav', { fetch: model('x', 503), key: 'k' })).toMatchObject({ status: 'error', code: 502 });
  });
});

describe('точність слів', () => {
  it('1 − WER по словах, без розділових знаків і регістру', () => {
    expect(wordAccuracy('Подарунок колезі на Різдво', 'подарунок колезі на різдво.')).toBe(1);
    expect(wordAccuracy('подарунок колезі на Різдво', 'подарунок колегі на Різдво')).toBe(0.75);
    expect(wordAccuracy('', '')).toBe(1);
  });
});
