import { findCard } from '../cards/index';
import { expandMain, type ParseResult } from '../decklist';
import { opponentOnStart } from '../engine/opponent';
import { INTERACTION_IDS } from '../interactions';
import { blackManaAvailable, makesBlack } from '../mana';
import { mulberry32, pick, shuffle } from '../rng';
import { emptyState, type GameState, type InteractionId } from '../state';

/** pass: the spot lets you pass the turn once (a pass-the-turn line); 'random' picks. */
export interface SpotOptions { pass?: boolean | 'random'; interaction?: InteractionId[] | 'random' }
export type SpotResult = { ok: true; state: GameState; code: string } | { ok: false; reason: string };

const LIVES = [20, 18, 17, 15, 13, 11, 9, 7];
const isLand = (name: string) => findCard(name)?.types.includes('Land') ?? false;

export function seedFromCode(code: string): number | undefined {
  const c = code.trim().toLowerCase();
  if (!/^[0-9a-z]{1,7}$/.test(c)) return undefined;
  const n = parseInt(c, 36);
  return n <= 0xffffffff ? n : undefined;
}

export function codeFromSeed(seed: number): string {
  return (seed >>> 0).toString(36);
}

/** A random pre-Doomsday spot from the list. The player casts Doomsday themselves. */
export function dealRandomSpot(deck: ParseResult, seed: number, opts: SpotOptions = {}): SpotResult {
  const all = expandMain(deck);
  if (!all.includes('Doomsday')) return { ok: false, reason: 'This list has no Doomsday.' };
  if (all.filter(makesBlack).length < 3) {
    return { ok: false, reason: "This list doesn't have enough black mana to cast Doomsday." };
  }

  const rand = mulberry32(seed);
  const bag = shuffle(all, rand);
  const take = (pred: (n: string) => boolean): string | undefined => {
    const i = bag.findIndex(pred);
    return i < 0 ? undefined : bag.splice(i, 1)[0];
  };

  const s = emptyState();
  let n = 0;
  const put = (zone: keyof GameState['zones'], name: string) => s.zones[zone].push({ id: `c${++n}`, name, tapped: false });

  put('hand', take((x) => x === 'Doomsday')!);
  const lands = 1 + Math.floor(rand() * 3);
  for (let i = 0; i < lands; i++) { const l = take(isLand); if (l) put('battlefield', l); }
  const extra = 2 + Math.floor(rand() * 4);
  for (let i = 0; i < extra; i++) { const c = take((x) => x !== 'Doomsday'); if (c) put('hand', c); }
  const dead = Math.floor(rand() * 3);
  for (let i = 0; i < dead; i++) { const c = take((x) => !isLand(x)); if (c) put('graveyard', c); }

  // Top up to BBB: a black land from the library first, then Lotus Petal, then Dark Ritual.
  while (blackManaAvailable(s) < 3) {
    const l = take((x) => isLand(x) && makesBlack(x));
    if (l) { put('battlefield', l); continue; }
    const petal = take((x) => x === 'Lotus Petal');
    if (petal) { put('hand', petal); continue; }
    const ritual = blackManaAvailable(s) >= 1 ? take((x) => x === 'Dark Ritual') : undefined;
    if (ritual) { put('hand', ritual); continue; }
    return { ok: false, reason: "This list doesn't have enough black mana to cast Doomsday." };
  }

  for (const c of bag) put('library', c);
  // Doomsday is a sorcery, so every spot is in your main phase. The pick always happens, so a code
  // deals the same cards whatever pass choice it's dealt with.
  const randomPass = pick<boolean>([false, true], rand);
  s.step = 'main';
  s.canPass = opts.pass === undefined || opts.pass === 'random' ? randomPass : opts.pass;
  s.life = pick(LIVES, rand);
  if (Array.isArray(opts.interaction)) s.interaction = [...opts.interaction];
  else {
    const choices = shuffle(INTERACTION_IDS.filter((x) => x !== 'none'), rand);
    s.interaction = choices.slice(0, Math.floor(rand() * 3));
  }
  s.oppHand = s.interaction.filter((i) => i !== 'none');
  s.seed = seed;
  opponentOnStart(s);
  return { ok: true, state: s, code: codeFromSeed(seed) };
}
