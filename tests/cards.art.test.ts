import { expect, test } from 'vitest';
import { lookupArt, type ArtEntry } from '../src/cards/art';

const entry = (artist: string): ArtEntry => ({ art: 'data:image/webp;base64,AAAA', artist, image: 'https://cards.scryfall.io/x.jpg' });
const TABLE = { 'thassas oracle': entry('Oracle Artist'), 'lim duls vault': entry('Vault Artist') };

test('art is found by the same loose name as card data', () => {
  expect(lookupArt(TABLE, "Thassa's Oracle")?.artist).toBe('Oracle Artist');
  expect(lookupArt(TABLE, 'Lim-Dûl’s Vault')?.artist).toBe('Vault Artist');
});

test('a missing card or an empty table has no art', () => {
  expect(lookupArt(TABLE, 'Doomsday')).toBeUndefined();
  expect(lookupArt({}, "Thassa's Oracle")).toBeUndefined();
});
