import sharp from 'sharp';
import { expect, test, vi } from 'vitest';
import { fetchArt, meetsMaxKb, meetsMinRatio, pickImages, shrinkArt, USER_AGENT } from '../scripts/fetch-art.ts';
import doomsday from './fixtures/scryfall-doomsday.json';
import dfc from './fixtures/scryfall-dfc.json';

// Fixtures are trimmed Scryfall card objects, written by hand.

const png = () => sharp({ create: { width: 626, height: 457, channels: 3, background: '#335577' } }).png().toBuffer();

test('pickImages reads a normal card', () => {
  expect(pickImages(doomsday)).toEqual({
    artCrop: 'https://cards.scryfall.io/art_crop/front/a/b/doomsday.jpg?1',
    normal: 'https://cards.scryfall.io/normal/front/a/b/doomsday.jpg?1',
    artist: 'Adrian Smith',
  });
});

test('pickImages uses the front face of a double-faced card', () => {
  expect(pickImages(dfc)).toEqual({
    artCrop: 'https://cards.scryfall.io/art_crop/front/c/d/dfc.jpg?1',
    normal: 'https://cards.scryfall.io/normal/front/c/d/dfc.jpg?1',
    artist: 'Front Artist',
  });
});

test('pickImages returns undefined without images', () => {
  expect(pickImages({ name: 'X' })).toBeUndefined();
  expect(pickImages(null)).toBeUndefined();
});

test('shrinkArt makes a 160px WebP data URI', async () => {
  const uri = await shrinkArt(await png());
  expect(uri.startsWith('data:image/webp;base64,')).toBe(true);
  const meta = await sharp(Buffer.from(uri.split(',')[1]!, 'base64')).metadata();
  expect(meta.format).toBe('webp');
  expect(meta.width).toBe(160);
});

test('fetchArt asks Scryfall in batches, politely, and skips failures', async () => {
  const image = await png();
  const calls: { url: string; method: string; headers: Record<string, string>; names: string[] }[] = [];
  const fakeFetch = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    const body = init?.body ? (JSON.parse(String(init.body)) as { identifiers: { name: string }[] }) : undefined;
    const names = body?.identifiers.map((i) => i.name) ?? [];
    calls.push({ url, method: init?.method ?? 'GET', headers: (init?.headers ?? {}) as Record<string, string>, names });
    if (url.includes('art_crop')) return new Response(image, { status: 200 });
    if (names.includes('Doomsday')) {
      return Response.json({
        data: [doomsday, dfc],
        not_found: names.filter((n) => n !== 'Doomsday' && n !== 'Front Face').map((name) => ({ name })),
      });
    }
    return new Response('{}', { status: 429 });
  }) as unknown as typeof fetch;
  const sleep = vi.fn(async (_ms: number) => {});
  const log = vi.fn();
  const busy = Array.from({ length: 74 }, (_, i) => `Busy ${i}`);

  const art = await fetchArt(['Doomsday', 'Nope', 'Front Face', ...busy], { fetch: fakeFetch, sleep, log });

  expect(Object.keys(art).sort()).toEqual(['doomsday', 'front face']);
  expect(art.doomsday!.artist).toBe('Adrian Smith');
  expect(art.doomsday!.image).toBe('https://cards.scryfall.io/normal/front/a/b/doomsday.jpg?1');
  expect(art.doomsday!.art.startsWith('data:image/webp;base64,')).toBe(true);
  expect(art['front face']!.artist).toBe('Front Artist');
  const logged = log.mock.calls.flat().join('\n');
  expect(logged).toMatch(/Nope/);
  expect(logged).toMatch(/Busy 73: Scryfall answered 429/);
  const api = calls.filter((c) => c.url.startsWith('https://api.scryfall.com/'));
  expect(api.map((c) => c.url)).toEqual(['https://api.scryfall.com/cards/collection', 'https://api.scryfall.com/cards/collection']);
  expect(api.map((c) => c.names.length)).toEqual([75, 2]);
  for (const c of api) {
    expect(c.method).toBe('POST');
    expect(c.headers['User-Agent']).toBe(USER_AGENT);
    expect(c.headers.Accept).toBe('application/json');
    expect(c.headers['Content-Type']).toBe('application/json');
  }
  expect(USER_AGENT).toBe('DoomsdayTrainer/0.1 (+https://github.com/rajprasad19/doomsday-trainer)');
  // One wait before every request after the first: 500 ms before an API call (Scryfall allows 2 a second), 100 ms before an image.
  expect(sleep.mock.calls.map(([ms]) => ms)).toEqual([100, 100, 500]);
});

test('the art run fails when too few cards got art', () => {
  expect(meetsMinRatio(5, 10, 0.9)).toBe(false);
  expect(meetsMinRatio(9, 10, 0.9)).toBe(true);
  expect(meetsMinRatio(0, 0, 0.9)).toBe(false);
});

test('the art run fails when the art file is over budget', () => {
  expect(meetsMaxKb(1250 * 1024, 1250)).toBe(true);
  expect(meetsMaxKb(1250 * 1024 + 1, 1250)).toBe(false);
});
