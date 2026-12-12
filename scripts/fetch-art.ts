import sharp from 'sharp';
import type { ArtEntry } from '../src/cards/art.ts';
import type { Background } from '../src/cards/background.ts';
import { normalizeName } from '../src/cards/normalize.ts';

// Fetches each card's art from Scryfall and shrinks it for the tiles.
// Scryfall's API rules: a descriptive User-Agent, an Accept header, and no more than 2 card lookups a second,
// so names go 75 at a time to /cards/collection with 500 ms between calls. Images come from cards.scryfall.io.
// Each card's art is its original: the oldest paper printing with its own artwork, found with one search a card.

export const USER_AGENT = 'DoomsdayTrainer/0.1 (+https://github.com/rajprasad19/doomsday-trainer)';
const API = 'https://api.scryfall.com/cards/collection';
const BATCH = 75;
const API_GAP_MS = 500;
const IMAGE_GAP_MS = 100;
const TILE_WIDTH = 160;
const BACKGROUND_MAX_WIDTH = 1000;
const BACKGROUND_BLUR = 4;
const SEARCH = 'https://api.scryfall.com/cards/search';
const API_HEADERS = { 'User-Agent': USER_AGENT, Accept: 'application/json' };

type Images = { artCrop: string; normal: string; artist: string };

/** The art crop, full image and artist of a Scryfall card: the card's own, else its front face's. */
export function pickImages(card: unknown): Images | undefined {
  const read = (x: unknown): Images | undefined => {
    const o = x as { image_uris?: { art_crop?: unknown; normal?: unknown }; artist?: unknown } | null;
    const art = o?.image_uris?.art_crop;
    const normal = o?.image_uris?.normal;
    if (typeof art !== 'string' || typeof normal !== 'string') return undefined;
    return { artCrop: art, normal, artist: typeof o?.artist === 'string' ? o.artist : '' };
  };
  const faces = (card as { card_faces?: unknown[] } | null)?.card_faces;
  return read(card) ?? (Array.isArray(faces) ? read(faces[0]) : undefined);
}

/** Shrink an image to tile width as a WebP data URI. */
export async function shrinkArt(bytes: Uint8Array): Promise<string> {
  const out = await sharp(bytes).resize({ width: TILE_WIDTH }).webp({ quality: 60 }).toBuffer();
  return `data:image/webp;base64,${out.toString('base64')}`;
}

/** Soften an art crop for the page background: its own width up to 1000 px, blurred, as a WebP data URI. */
export async function blurArt(bytes: Uint8Array): Promise<string> {
  const out = await sharp(bytes)
    .resize({ width: BACKGROUND_MAX_WIDTH, withoutEnlargement: true })
    .blur(BACKGROUND_BLUR)
    .webp({ quality: 70 })
    .toBuffer();
  return `data:image/webp;base64,${out.toString('base64')}`;
}

/** The search for a card's oldest paper printing with its own artwork: the first result is the original. */
export function oldestPrintingUrl(oracleId: string): string {
  return `${SEARCH}?q=${encodeURIComponent(`oracleid:${oracleId} game:paper`)}&unique=art&order=released&dir=asc`;
}

export interface FetchDeps { fetch: typeof fetch; sleep: (ms: number) => Promise<void>; log: (s: string) => void }

/**
 * Art for each name, keyed by normalizeName, from each card's oldest printing (its default printing when the
 * search fails); a card Scryfall can't give is logged and skipped. `cards` holds the printing each name used.
 */
export async function fetchArt(names: string[], deps: FetchDeps): Promise<{ art: Record<string, ArtEntry>; cards: Map<string, unknown> }> {
  const out: Record<string, ArtEntry> = {};
  const chosen = new Map<string, unknown>();
  let first = true;
  const get = async (url: string, init: RequestInit, gap: number) => {
    if (!first) await deps.sleep(gap);
    first = false;
    return deps.fetch(url, init);
  };
  for (let i = 0; i < names.length; i += BATCH) {
    const batch = names.slice(i, i + BATCH);
    const cards = new Map<string, unknown>();
    try {
      const res = await get(API, {
        method: 'POST',
        headers: { ...API_HEADERS, 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifiers: batch.map((name) => ({ name })) }),
      }, API_GAP_MS);
      if (!res.ok) { for (const name of batch) deps.log(`skip ${name}: Scryfall answered ${res.status}`); continue; }
      const { data } = (await res.json()) as { data?: { name?: unknown }[] };
      for (const card of data ?? []) if (typeof card?.name === 'string') cards.set(normalizeName(card.name), card);
    } catch (e) {
      for (const name of batch) deps.log(`skip ${name}: ${e instanceof Error ? e.message : String(e)}`);
      continue;
    }
    // The oldest printing with the card's own artwork; the default printing when that can't be had.
    const oldest = async (name: string, card: unknown): Promise<unknown> => {
      const fallback = (reason: string) => { deps.log(`using default printing for ${name}: ${reason}`); return card; };
      const id = (card as { oracle_id?: unknown }).oracle_id;
      if (typeof id !== 'string') return fallback('no oracle id');
      try {
        const res = await get(oldestPrintingUrl(id), { headers: API_HEADERS }, API_GAP_MS);
        if (!res.ok) return fallback(`Scryfall answered ${res.status}`);
        const { data } = (await res.json()) as { data?: unknown[] };
        return data?.[0] ?? fallback('no printings found');
      } catch (e) {
        return fallback(e instanceof Error ? e.message : String(e));
      }
    };
    for (const name of batch) {
      try {
        const found = cards.get(normalizeName(name));
        if (!found) { deps.log(`skip ${name}: not found on Scryfall`); continue; }
        const card = await oldest(name, found);
        chosen.set(normalizeName(name), card);
        const images = pickImages(card);
        if (!images) { deps.log(`skip ${name}: no images`); continue; }
        const img = await get(images.artCrop, { headers: { 'User-Agent': USER_AGENT } }, IMAGE_GAP_MS);
        if (!img.ok) { deps.log(`skip ${name}: art answered ${img.status}`); continue; }
        const art = await shrinkArt(new Uint8Array(await img.arrayBuffer()));
        out[normalizeName(name)] = { art, artist: images.artist, image: images.normal };
      } catch (e) {
        deps.log(`skip ${name}: ${e instanceof Error ? e.message : String(e)}`);
      }
    }
  }
  return { art: out, cards: chosen };
}

/** Doomsday's background from the printing its art came from; undefined (and logged) when it can't be made. */
export async function makeBackground(card: unknown, deps: FetchDeps): Promise<Background | undefined> {
  if (!card) { deps.log('background: Doomsday was not fetched'); return undefined; }
  const images = pickImages(card);
  if (!images) { deps.log('background: Doomsday has no images'); return undefined; }
  try {
    await deps.sleep(IMAGE_GAP_MS);
    const img = await deps.fetch(images.artCrop, { headers: { 'User-Agent': USER_AGENT } });
    if (!img.ok) { deps.log(`background: art answered ${img.status}`); return undefined; }
    const set = (card as { set_name?: unknown }).set_name;
    return { image: await blurArt(new Uint8Array(await img.arrayBuffer())), artist: images.artist, set: typeof set === 'string' ? set : '' };
  } catch (e) {
    deps.log(`background: ${e instanceof Error ? e.message : String(e)}`);
    return undefined;
  }
}

/** The run's quality bar: at least `ratio` of the cards got art (and there were cards to get). */
export function meetsMinRatio(got: number, total: number, ratio: number): boolean {
  return total > 0 && got / total >= ratio;
}

/** The page-weight bar: the art file is at most `maxKb` kilobytes. */
export function meetsMaxKb(bytes: number, maxKb: number): boolean {
  return bytes <= maxKb * 1024;
}
