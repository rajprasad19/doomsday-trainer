import { findCard } from '../cards/index';
import type { CardDef, ManaColor } from '../cards/types';
import type { GameState } from '../state';

export interface Cost { generic: number; colored: ManaColor[]; phyrexian: ManaColor[] }

const COLORS: ManaColor[] = ['W', 'U', 'B', 'R', 'G'];
/** Mana sources that sacrifice themselves: auto-pay never uses these. */
const SACRIFICED = new Set(['Lotus Petal', "Lion's Eye Diamond"]);
const CAVERN = 'Cavern of Souls';

/** "{3}{U}{U}" → { generic: 3, colored: ['U','U'] }. Unknown symbols are ignored. */
export function parseCost(cost: string): Cost {
  const out: Cost = { generic: 0, colored: [], phyrexian: [] };
  for (const [, sym] of cost.matchAll(/\{([^}]+)\}/g)) {
    const s = sym!.toUpperCase();
    if (/^\d+$/.test(s)) out.generic += Number(s);
    else if (/^[WUBRGC]$/.test(s)) out.colored.push(s as ManaColor);
    else if (/^[WUBRG]\/P$/.test(s)) out.phyrexian.push(s[0] as ManaColor);
  }
  return out;
}

/** Colours a permanent makes when you tap it yourself. Cavern of Souls: C. */
export function landColors(name: string, extra: readonly CardDef[] = []): ManaColor[] {
  if (name === CAVERN) return ['C'];
  return [...(findCard(name, extra)?.produces ?? [])];
}

function sourceColors(name: string, forCreature: boolean, extra: readonly CardDef[]): ManaColor[] {
  if (name === CAVERN && forCreature) return ['C', ...COLORS];
  return landColors(name, extra);
}

/** {U} symbols (Phyrexian included) in the mana costs of your permanents. */
export function devotionToBlue(s: GameState, extra: readonly CardDef[] = []): number {
  let n = 0;
  for (const p of s.zones.battlefield) {
    if (p.kind) continue;
    const c = parseCost(findCard(p.name, extra)?.cost ?? '');
    n += c.colored.filter((x) => x === 'U').length + c.phyrexian.filter((x) => x === 'U').length;
  }
  return n;
}

const poolTotal = (s: GameState) => Object.values(s.mana).reduce((a, b) => a + b, 0);

/** Mana you could still spend without sacrificing anything: pool + untapped sources. */
export function spareMana(s: GameState, extra: readonly CardDef[] = []): number {
  const sources = s.zones.battlefield.filter((p) => !p.tapped && !SACRIFICED.has(p.name) && landColors(p.name, extra).length > 0);
  return poolTotal(s) + sources.length;
}

export interface PayResult { ok: boolean; state: GameState; problem?: string; usedCavern: boolean }

/**
 * Pay a cost the way a careful player would: pool first, then untapped sources, using for
 * each coloured pip the source with the fewest colours. Never sacrifices Petal or LED.
 * Returns a new state; `s` is untouched. On failure the returned state is `s` itself.
 */
export function autoPay(
  s: GameState, cost: Cost,
  opts: { forCreature: boolean; phyrexianWithLife: boolean; extra?: readonly CardDef[] },
): PayResult {
  const extra = opts.extra ?? [];
  const n = structuredClone(s);
  let usedCavern = false;
  const colored = [...cost.colored];
  for (const c of cost.phyrexian) {
    if (opts.phyrexianWithLife) n.life -= 2;
    else colored.push(c);
  }

  // Coloured pips from the pool, then from sources.
  const unpaid: ManaColor[] = [];
  for (const c of colored) {
    if (n.mana[c] > 0) n.mana[c] -= 1;
    else unpaid.push(c);
  }
  const sources = () => n.zones.battlefield
    .filter((p) => !p.tapped && !p.kind && !SACRIFICED.has(p.name))
    .map((p) => ({ p, colors: sourceColors(p.name, opts.forCreature, extra) }))
    .filter((x) => x.colors.length > 0)
    .sort((a, b) => a.colors.length - b.colors.length);
  let missing = 0;
  for (const c of unpaid) {
    const src = sources().find((x) => x.colors.includes(c));
    if (!src) { missing += 1; continue; }
    src.p.tapped = true;
    if (src.p.name === CAVERN) usedCavern = true;
  }

  // Generic: pool (colourless first), then any source.
  let generic = cost.generic;
  for (const c of ['C', ...COLORS] as ManaColor[]) {
    const use = Math.min(n.mana[c], generic);
    n.mana[c] -= use;
    generic -= use;
  }
  while (generic > 0) {
    const src = sources()[0];
    if (!src) break;
    src.p.tapped = true;
    generic -= 1;
  }
  missing += generic;

  if (missing > 0) return { ok: false, state: s, problem: `Not enough mana: you need ${missing} more.`, usedCavern: false };
  return { ok: true, state: n, usedCavern };
}
