import { CARD_DATA } from './data';
import type { CardDef } from './types';

export type { CardDef } from './types';

/** Loose key for card names: front face only, no case, accents, apostrophes or punctuation. */
export function normalizeName(s: string): string {
  const front = s.split('//')[0] ?? '';
  return front
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

let index: Map<string, CardDef> | undefined;

export function cardIndex(): Map<string, CardDef> {
  if (!index) index = new Map(CARD_DATA.map((c) => [normalizeName(c.name), c]));
  return index;
}

export function findCard(name: string, extra?: readonly CardDef[]): CardDef | undefined {
  const key = normalizeName(name);
  const builtin = cardIndex().get(key);
  if (builtin) return builtin;
  return extra?.find((c) => normalizeName(c.name) === key);
}
