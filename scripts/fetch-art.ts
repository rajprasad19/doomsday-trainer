import sharp from 'sharp';
import type { ArtEntry } from '../src/cards/art.ts';
import { normalizeName } from '../src/cards/normalize.ts';

// Fetches each card's art from Scryfall and shrinks it for the tiles.
// Scryfall's API rules: a descriptive User-Agent, an Accept header, and no more than 2 card lookups a second,
// so names go 75 at a time to /cards/collection with 500 ms between calls. Images come from cards.scryfall.io.

export const USER_AGENT = 'DoomsdayTrainer/0.1 (+https://github.com/rajprasad19/doomsday-trainer)';
const API = 'https://api.scryfall.com/cards/collection';
const BATCH = 75;
const API_GAP_MS = 500;
const IMAGE_GAP_MS = 100;
const TILE_WIDTH = 160;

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

export interface FetchDeps { fetch: typeof fetch; sleep: (ms: number) => Promise<void>; log: (s: string) => void }

/** Art for each name, keyed by normalizeName; a card Scryfall can't give is logged and skipped. */
export async function fetchArt(names: string[], deps: FetchDeps): Promise<Record<string, ArtEntry>> {
  const out: Record<string, ArtEntry> = {};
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
        headers: { 'User-Agent': USER_AGENT, Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifiers: batch.map((name) => ({ name })) }),
      }, API_GAP_MS);
      if (!res.ok) { for (const name of batch) deps.log(`skip ${name}: Scryfall answered ${res.status}`); continue; }
      const { data } = (await res.json()) as { data?: { name?: unknown }[] };
      for (const card of data ?? []) if (typeof card?.name === 'string') cards.set(normalizeName(card.name), card);
    } catch (e) {
      for (const name of batch) deps.log(`skip ${name}: ${e instanceof Error ? e.message : String(e)}`);
      continue;
    }
    for (const name of batch) {
      try {
        const card = cards.get(normalizeName(name));
        if (!card) { deps.log(`skip ${name}: not found on Scryfall`); continue; }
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
  return out;
}

/** The run's quality bar: at least `ratio` of the cards got art (and there were cards to get). */
export function meetsMinRatio(got: number, total: number, ratio: number): boolean {
  return total > 0 && got / total >= ratio;
}

/** The page-weight bar: the art file is at most `maxKb` kilobytes. */
export function meetsMaxKb(bytes: number, maxKb: number): boolean {
  return bytes <= maxKb * 1024;
}
