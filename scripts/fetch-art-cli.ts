// npm run fetch-art [-- --min-ratio 0.9 --max-kb 1250] — writes src/cards/art.generated.json from Scryfall.
import { statSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { CARD_DATA } from '../src/cards/data.ts';
import { fetchArt, meetsMaxKb, meetsMinRatio } from './fetch-art.ts';

const { values } = parseArgs({ options: { 'min-ratio': { type: 'string' }, 'max-kb': { type: 'string' } } });
const OUT = new URL('../src/cards/art.generated.json', import.meta.url);
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

const names = [...new Set(CARD_DATA.map((c) => c.name))];
const art = await fetchArt(names, { fetch, sleep, log: console.log });
const got = Object.keys(art).length;
console.log(`card art: ${got} of ${names.length} cards`);

const ratio = values['min-ratio'] === undefined ? undefined : Number(values['min-ratio']);
if (ratio !== undefined && !meetsMinRatio(got, names.length, ratio)) {
  console.error(`card art: only ${got} of ${names.length} cards; need ${ratio * 100}%. Nothing written.`);
  process.exit(1);
}
const sorted = Object.fromEntries(Object.keys(art).sort().map((k) => [k, art[k]]));
writeFileSync(OUT, `${JSON.stringify(sorted, null, 2)}\n`);
const maxKb = values['max-kb'] === undefined ? undefined : Number(values['max-kb']);
const bytes = statSync(OUT).size;
console.log(`card art: ${Math.round(bytes / 1024)} KB`);
if (maxKb !== undefined && !meetsMaxKb(bytes, maxKb)) {
  console.error(`card art: ${Math.round(bytes / 1024)} KB is over the ${maxKb} KB budget.`);
  process.exit(1);
}
