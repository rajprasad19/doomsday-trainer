import type { ManaColor } from './cards/types';
import { findInstance, type GameState, type Zone } from './state';

export type Action =
  | { type: 'move'; id: string; to: Zone; at?: 'top' | 'bottom' }
  | { type: 'draw'; n?: number }
  | { type: 'tap'; id: string; tapped: boolean }
  | { type: 'counter'; field: 'life' | 'storm'; delta: number }
  | { type: 'mana'; color: ManaColor; delta: number }
  | { type: 'emptyMana' }
  /** Doomsday resolving: instance ids from library + graveyard, top card first. */
  | { type: 'lockPile'; pile: string[] };

export const EMPTY_LIBRARY_NOTE = 'Drew from an empty library';

/** How many cards the Doomsday pile must hold: five, or the whole pool if it is smaller. */
export function pileRequirement(s: GameState): number {
  return Math.min(5, s.zones.library.length + s.zones.graveyard.length);
}

/** Pure: returns a new state and never touches `s`. Throws on an invalid action. */
export function reduce(s: GameState, a: Action): GameState {
  const next = structuredClone(s);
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
      return next;
    }
    case 'draw': {
      for (let i = 0; i < (a.n ?? 1); i++) {
        const top = next.zones.library.shift();
        if (!top) {
          if (!next.notes.includes(EMPTY_LIBRARY_NOTE)) next.notes.push(EMPTY_LIBRARY_NOTE);
          break;
        }
        next.zones.hand.push(top);
      }
      return next;
    }
    case 'tap': {
      const card = next.zones.battlefield.find((c) => c.id === a.id);
      if (!card) throw new Error(`No permanent with id ${a.id}`);
      card.tapped = a.tapped;
      return next;
    }
    case 'counter': {
      if (a.field === 'life') next.life += a.delta;
      else next.storm = Math.max(0, next.storm + a.delta);
      return next;
    }
    case 'mana': {
      next.mana[a.color] = Math.max(0, next.mana[a.color] + a.delta);
      return next;
    }
    case 'emptyMana': {
      for (const k of Object.keys(next.mana) as ManaColor[]) next.mana[k] = 0;
      return next;
    }
    case 'lockPile':
      return lockPile(next, a.pile);
  }
}

function lockPile(s: GameState, pile: string[]): GameState {
  if (s.pileLocked) throw new Error('The pile is already locked in');
  const ddIndex = s.zones.stack.map((c) => c.name).lastIndexOf('Doomsday');
  if (ddIndex < 0) throw new Error('Doomsday is not on the stack');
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

  const [doomsday] = s.zones.stack.splice(ddIndex, 1);
  s.zones.library = chosen.map((c) => ({ ...c, tapped: false }));
  s.zones.graveyard = [doomsday!];
  s.zones.exile.push(...rest);
  if (s.life > 0) s.life -= Math.ceil(s.life / 2);
  s.pileLocked = true;
  return s;
}
