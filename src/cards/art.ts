import { normalizeName } from './normalize';

/** A built-in card's art: a small WebP data URI for tiles, the artist, and Scryfall's full card image URL. */
export interface ArtEntry { art: string; artist: string; image: string }

// The generated file is written by `npm run fetch-art` (the Card art workflow); absent, every card is a text tile.
const files = import.meta.glob<Record<string, ArtEntry>>('./art.generated.json', { eager: true, import: 'default' });
const ART: Record<string, ArtEntry> = files['./art.generated.json'] ?? {};

export function lookupArt(table: Record<string, ArtEntry>, name: string): ArtEntry | undefined {
  return table[normalizeName(name)];
}

export function artFor(name: string): ArtEntry | undefined {
  return lookupArt(ART, name);
}
