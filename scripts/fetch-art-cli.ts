// npm run fetch-art — writes src/cards/art.generated.json from Scryfall.
import { writeFileSync } from 'node:fs';
import { CARD_DATA } from '../src/cards/data.ts';
import { fetchArt } from './fetch-art.ts';

const OUT = new URL('../src/cards/art.generated.json', import.meta.url);
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

const names = [...new Set(CARD_DATA.map((c) => c.name))];
const art = await fetchArt(names, { fetch, sleep, log: console.log });
const sorted = Object.fromEntries(Object.keys(art).sort().map((k) => [k, art[k]]));
writeFileSync(OUT, `${JSON.stringify(sorted, null, 2)}\n`);
console.log(`card art: ${Object.keys(sorted).length} of ${names.length} cards`);
