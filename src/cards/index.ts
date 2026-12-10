import { CARD_DATA } from './data';
import type { CardDef } from './types';

export type { CardDef } from './types';
import { normalizeName } from './normalize';
export { normalizeName };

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
