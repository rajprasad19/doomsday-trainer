import type { CardDef, ManaColor } from './cards/types';
import { activate, cast, playLand, resolveTop, type Ability, type CastMode, type PetalUse } from './engine/play';
import { applyChoice } from './engine/run';
import { mulberry32 } from './rng';
import { findInstance, markOverride, type GameState, type Zone } from './state';

export type Action =
  | { type: 'move'; id: string; to: Zone; at?: 'top' | 'bottom' }
  | { type: 'draw'; n?: number }
  | { type: 'tap'; id: string; tapped: boolean }
  | { type: 'counter'; field: 'life' | 'storm'; delta: number }
  | { type: 'mana'; color: ManaColor; delta: number }
  | { type: 'emptyMana' }
  /** Your turn begins: untap, empty the pool, reset storm (spells this turn), draw. */
  | { type: 'startTurn' }
  /** End your turn after Doomsday: the opponent's turn comes next, where you can still cast instants. */
  | { type: 'passTurn' }
  /** Cast a spell; `force` skips the cost and timing checks ("Cast anyway"). */
  | { type: 'cast'; id: string; mode?: CastMode; exileId?: string; returnId?: string; targetId?: string; force?: boolean; petals?: PetalUse[] }
  /** mana: tap for `color`; sacMana: Lotus Petal; crack: LED; cycle: from hand; fetch: fetchland. */
  | { type: 'activate'; id: string; ability: Ability; color?: ManaColor; sacId?: string }
  | { type: 'resolveTop' }
  /** Play a land from hand. */
  | { type: 'playLand'; id: string }
  /** Answer the pending choice. */
  | { type: 'choose'; picks: string[] }
  /** Doomsday resolving: instance ids from library + graveyard, top card first. */
  | { type: 'lockPile'; pile: string[] };

/** You may pass the turn now: the drill allows it, the pile is locked and nothing is waiting on you. */
export function canPassTurn(s: GameState): boolean {
  return !!s.canPass && s.step === 'main' && s.pileLocked && !s.zones.stack.length && !s.pending && !s.resolving && !s.outcome;
}

const LAND_DROP_NOTE = 'Land drop used this turn.';

export const LOST_EMPTY_LIBRARY = 'You drew from an empty library.';
export const LOST_NO_LIFE = 'Your life reached 0.';

/** A number in [0,1) from the state's seed; advances the seed. Mutates `s`. */
export function nextRandom(s: GameState): number {
  const rand = mulberry32(s.seed);
  const x = rand();
  s.seed = Math.floor(rand() * 0xffffffff) >>> 0;
  return x;
}

/** Set a loss if life has reached 0. Mutates `s`. */
export function checkOutcome(s: GameState): void {
  if (!s.outcome && s.life <= 0) s.outcome = { result: 'lost', reason: LOST_NO_LIFE };
}

const PLACE: Record<Zone, string> = {
  hand: 'your hand', battlefield: 'the battlefield', stack: 'the stack', graveyard: 'your graveyard',
  exile: 'exile', library: 'the top of your library',
};

/** Draw n; drawing from an empty library loses. Mutates `s`. */
export function drawCards(s: GameState, n: number): void {
  for (let i = 0; i < n; i++) {
    const top = s.zones.library.shift();
    if (!top) {
      s.outcome ??= { result: 'lost', reason: LOST_EMPTY_LIBRARY };
      return;
    }
    s.zones.hand.push(top);
  }
}

/** How many cards the Doomsday pile must hold: five, or the whole pool if it is smaller. */
export function pileRequirement(s: GameState): number {
  return Math.min(5, s.zones.library.length + s.zones.graveyard.length);
}

/** Pure: returns a new state and never touches `s`. Throws on an invalid action. */
/** `extra` holds the card definitions of a pasted list's custom cards. */
export function reduce(s: GameState, a: Action, extra: readonly CardDef[] = []): GameState {
  if (s.outcome) throw new Error('The game is over.');
  if (s.pending && a.type !== 'choose') throw new Error('Finish the current choice first.');
  const next = apply(structuredClone(s), a, extra);
  checkOutcome(next);
  return next;
}

function apply(next: GameState, a: Action, extra: readonly CardDef[]): GameState {
  switch (a.type) {
    case 'move': {
      const found = findInstance(next, a.id);
      if (!found) throw new Error(`No card with id ${a.id}`);
      next.zones[found.zone].splice(found.index, 1);
      const card = { ...found.card, tapped: a.to === 'battlefield' ? found.card.tapped : false };
      const dest = next.zones[a.to];
      const toTop = a.to === 'library' ? a.at !== 'bottom' : a.at === 'top';
      if (a.to === 'library' && toTop) dest.unshift(card);
      else dest.push(card);
      markOverride(next, `Moved ${card.name} to ${a.to === 'library' && !toTop ? 'the bottom of your library' : PLACE[a.to]}.`);
      return next;
    }
    case 'draw':
      drawCards(next, a.n ?? 1);
      markOverride(next, (a.n ?? 1) === 1 ? 'Drew a card.' : `Drew ${a.n} cards.`);
      return next;
    case 'startTurn':
      for (const c of next.zones.battlefield) c.tapped = false;
      for (const k of Object.keys(next.mana) as ManaColor[]) next.mana[k] = 0;
      next.storm = 0;
      next.step = 'main';
      next.notes = next.notes.filter((n) => n !== LAND_DROP_NOTE);
      drawCards(next, 1);
      return next;
    case 'passTurn':
      if (!canPassTurn(next)) throw new Error("You can't pass the turn now.");
      for (const k of Object.keys(next.mana) as ManaColor[]) next.mana[k] = 0;
      next.storm = 0;
      next.step = 'oppEnd';
      next.canPass = false;
      next.log.push("You pass the turn. The opponent does nothing but hold their interaction.");
      return next;
    case 'tap': {
      const card = next.zones.battlefield.find((c) => c.id === a.id);
      if (!card) throw new Error(`No permanent with id ${a.id}`);
      if (card.tapped && !a.tapped) markOverride(next, `Untapped ${card.name}.`);
      card.tapped = a.tapped;
      return next;
    }
    case 'counter': {
      if (a.field === 'life') {
        next.life += a.delta;
        if (a.delta > 0) markOverride(next, 'Raised your life.');
      } else {
        next.storm = Math.max(0, next.storm + a.delta);
        if (a.delta !== 0) markOverride(next, 'Changed storm.');
      }
      return next;
    }
    case 'mana': {
      next.mana[a.color] = Math.max(0, next.mana[a.color] + a.delta);
      if (a.delta > 0) markOverride(next, `Added ${a.color} mana.`);
      return next;
    }
    case 'emptyMana': {
      for (const k of Object.keys(next.mana) as ManaColor[]) next.mana[k] = 0;
      return next;
    }
    case 'cast': {
      const { type: _t, id, ...o } = a;
      cast(next, id, o, extra);
      return next;
    }
    case 'activate': {
      const { type: _t, id, ...o } = a;
      activate(next, id, o, extra);
      return next;
    }
    case 'resolveTop':
      resolveTop(next, extra);
      return next;
    case 'playLand':
      playLand(next, a.id, extra);
      return next;
    case 'choose':
      applyChoice(next, a.picks, extra);
      return next;
    case 'lockPile':
      return lockPile(next, a.pile);
  }
}

function lockPile(s: GameState, pile: string[]): GameState {
  if (s.pileLocked) throw new Error('The pile is already locked in');
  const ddIndex = s.zones.stack.map((c) => c.name).lastIndexOf('Doomsday');
  if (ddIndex < 0) throw new Error('Doomsday is not on the stack');
  lockIn(s, pile, ddIndex);
  return s;
}

/**
 * Doomsday resolves with `pile` (ids from library + graveyard, top card first): the pile becomes
 * your library, everything else in those zones is exiled, Doomsday (stack index `ddIndex`) goes to
 * the graveyard and you lose half your life, rounded up. Mutates `s`.
 */
export function lockIn(s: GameState, pile: string[], ddIndex: number): void {
  const need = pileRequirement(s);
  if (pile.length !== need) throw new Error(`The pile needs exactly ${need} cards`);
  if (new Set(pile).size !== pile.length) throw new Error('A card is in the pile twice');

  const pool = [...s.zones.library, ...s.zones.graveyard];
  const chosen = pile.map((id) => {
    const c = pool.find((p) => p.id === id);
    if (!c) throw new Error(`Card ${id} is not in your library or graveyard`);
    return c;
  });
  const rest = pool.filter((c) => !pile.includes(c.id));

  const [doomsday] = ddIndex >= 0 ? s.zones.stack.splice(ddIndex, 1) : [];
  s.zones.library = chosen.map((c) => ({ ...c, tapped: false }));
  s.zones.graveyard = doomsday ? [{ id: doomsday.id, name: doomsday.name, tapped: false }] : [];
  s.zones.exile.push(...rest);
  if (s.life > 0) s.life -= Math.ceil(s.life / 2);
  s.pileLocked = true;
}
