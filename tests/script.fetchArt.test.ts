import sharp from 'sharp';
import { expect, test, vi } from 'vitest';
import { blurArt, fetchArt, makeBackground, meetsMaxKb, meetsMinRatio, pickImages, shrinkArt, USER_AGENT } from '../scripts/fetch-art.ts';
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

/** Doomsday's oldest printing, as the search returns it. */
const OLDEST = {
  object: 'card', name: 'Doomsday', oracle_id: 'dd-oracle', artist: 'Adrian Smith', set_name: 'Weatherlight',
  image_uris: {
    normal: 'https://cards.scryfall.io/normal/front/w/l/doomsday-wth.jpg?1',
    art_crop: 'https://cards.scryfall.io/art_crop/front/w/l/doomsday-wth.jpg?1',
  },
};
const SEARCH = 'https://api.scryfall.com/cards/search?q=oracleid%3Add-oracle%20game%3Apaper&unique=art&order=released&dir=asc';

type Call = { url: string; method: string; headers: Record<string, string>; names: string[] };
function fakeScryfall(image: Buffer, search: (url: string) => Response | Promise<Response> = () => Response.json({ data: [OLDEST] })) {
  const calls: Call[] = [];
  const fake = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    const body = init?.body ? (JSON.parse(String(init.body)) as { identifiers: { name: string }[] }) : undefined;
    const names = body?.identifiers.map((i) => i.name) ?? [];
    calls.push({ url, method: init?.method ?? 'GET', headers: (init?.headers ?? {}) as Record<string, string>, names });
    if (url.includes('art_crop')) return new Response(new Uint8Array(image), { status: 200 });
    if (url.startsWith('https://api.scryfall.com/cards/search')) return search(url);
    if (names.includes('Doomsday')) {
      return Response.json({
        data: [doomsday, dfc],
        not_found: names.filter((n) => n !== 'Doomsday' && n !== 'Front Face').map((name) => ({ name })),
      });
    }
    return new Response('{}', { status: 429 });
  }) as unknown as typeof fetch;
  return { calls, fetch: fake };
}

test('fetchArt asks Scryfall in batches, politely, takes the oldest printing, and skips failures', async () => {
  const { calls, fetch: fakeFetch } = fakeScryfall(await png());
  const sleep = vi.fn(async (_ms: number) => {});
  const log = vi.fn();
  const busy = Array.from({ length: 74 }, (_, i) => `Busy ${i}`);

  const { art, cards } = await fetchArt(['Doomsday', 'Nope', 'Front Face', ...busy], { fetch: fakeFetch, sleep, log });

  expect(Object.keys(art).sort()).toEqual(['doomsday', 'front face']);
  // Doomsday comes from its oldest printing: art, full card and artist.
  expect(art.doomsday!.image).toBe('https://cards.scryfall.io/normal/front/w/l/doomsday-wth.jpg?1');
  expect(calls.some((c) => c.url === 'https://cards.scryfall.io/art_crop/front/w/l/doomsday-wth.jpg?1')).toBe(true);
  expect(art.doomsday!.artist).toBe('Adrian Smith');
  expect(art.doomsday!.art.startsWith('data:image/webp;base64,')).toBe(true);
  expect(cards.get('doomsday')).toEqual(OLDEST);
  // The double-faced card has no oracle id in the fixture: it keeps its default printing.
  expect(art['front face']!.artist).toBe('Front Artist');
  const logged = log.mock.calls.flat().join('\n');
  expect(logged).toMatch(/Nope/);
  expect(logged).toMatch(/using default printing for Front Face: no oracle id/);
  expect(logged).toMatch(/Busy 73: Scryfall answered 429/);

  const api = calls.filter((c) => c.url.startsWith('https://api.scryfall.com/'));
  expect(api.map((c) => c.url)).toEqual(['https://api.scryfall.com/cards/collection', SEARCH, 'https://api.scryfall.com/cards/collection']);
  expect(api.filter((c) => c.method === 'POST').map((c) => c.names.length)).toEqual([75, 2]);
  for (const c of api) {
    expect(c.headers['User-Agent']).toBe(USER_AGENT);
    expect(c.headers.Accept).toBe('application/json');
  }
  expect(api[1]!.method).toBe('GET');
  expect(USER_AGENT).toBe('DoomsdayTrainer/0.1 (+https://github.com/rajprasad19/doomsday-trainer)');
  // One wait before every request after the first: 500 ms before an API call (Scryfall allows 2 a second), 100 ms before an image.
  expect(sleep.mock.calls.map(([ms]) => ms)).toEqual([500, 100, 100, 500]);
});

test('a failed or empty search falls back to the default printing', async () => {
  for (const [search, reason] of [
    [() => new Response('{}', { status: 404 }), 'Scryfall answered 404'],
    [() => Response.json({ data: [] }), 'no printings found'],
    [() => { throw new Error('socket hang up'); }, 'socket hang up'],
  ] as [() => Response, string][]) {
    const { fetch: fakeFetch } = fakeScryfall(await png(), search);
    const log = vi.fn();
    const { art, cards } = await fetchArt(['Doomsday'], { fetch: fakeFetch, sleep: async () => {}, log });
    expect(art.doomsday!.image).toBe('https://cards.scryfall.io/normal/front/a/b/doomsday.jpg?1');
    expect(cards.get('doomsday')).toEqual(doomsday);
    expect(log.mock.calls.flat().join('\n')).toContain(`using default printing for Doomsday: ${reason}`);
  }
});

test('blurArt keeps the width up to 1000 px and makes WebP', async () => {
  const small = await blurArt(await png());
  const meta = await sharp(Buffer.from(small.split(',')[1]!, 'base64')).metadata();
  expect(small.startsWith('data:image/webp;base64,')).toBe(true);
  expect(meta.width).toBe(626);
  const wide = await sharp({ create: { width: 1600, height: 900, channels: 3, background: '#553377' } }).png().toBuffer();
  expect((await sharp(Buffer.from((await blurArt(wide)).split(',')[1]!, 'base64')).metadata()).width).toBe(1000);
});

test("makeBackground: Doomsday's chosen printing, blurred, with its artist and set", async () => {
  const { calls, fetch: fakeFetch } = fakeScryfall(await png());
  const sleep = vi.fn(async (_ms: number) => {});
  const bg = await makeBackground(OLDEST, { fetch: fakeFetch, sleep, log: vi.fn() });
  expect(bg).toEqual({ image: expect.stringMatching(/^data:image\/webp;base64,/), artist: 'Adrian Smith', set: 'Weatherlight' });
  expect(calls.map((c) => c.url)).toEqual(['https://cards.scryfall.io/art_crop/front/w/l/doomsday-wth.jpg?1']);
  expect(calls[0]!.headers['User-Agent']).toBe(USER_AGENT);
  expect(sleep.mock.calls.map(([ms]) => ms)).toEqual([100]);
});

test('makeBackground gives up quietly: no card, no images, or a failed image', async () => {
  const log = vi.fn();
  const deps = (status: number) => ({ fetch: (async () => new Response('x', { status })) as unknown as typeof fetch, sleep: async () => {}, log });
  expect(await makeBackground(undefined, deps(200))).toBeUndefined();
  expect(await makeBackground({ name: 'Doomsday' }, deps(200))).toBeUndefined();
  expect(await makeBackground(OLDEST, deps(500))).toBeUndefined();
  expect(log.mock.calls.flat().join('\n')).toMatch(/background: .*500/);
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
