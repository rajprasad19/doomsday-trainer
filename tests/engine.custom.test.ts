import { expect, test } from 'vitest';
import { reduce } from '../src/actions';
import type { CardDef } from '../src/cards/types';
import type { GameState } from '../src/state';
import { stateWith } from './helpers';

// A pasted list's custom cards reach the engine as `extra`: the rules must see them everywhere.
const FAMILIAR: CardDef = { name: 'Test Familiar', cost: '{U}{U}', mv: 2, types: ['Creature'], text: '', tags: [] };
const POOL: CardDef = { name: 'Test Pool', cost: '', mv: 0, types: ['Land'], subtypes: 'Island Swamp', text: '', tags: [], produces: ['U', 'B'] };
const EXTRA = [FAMILIAR, POOL];
const id = (s: GameState, zone: keyof GameState['zones'], name: string) => s.zones[zone].find((c) => c.name === name)!.id;

test("the Oracle's trigger counts a custom permanent's devotion", () => {
  const s = stateWith({ hand: ["Thassa's Oracle"], battlefield: ['Island', 'Island', 'Test Familiar'], library: ['A', 'B', 'C', 'D'] });
  let r = reduce(s, { type: 'cast', id: id(s, 'hand', "Thassa's Oracle") }, EXTRA);
  r = reduce(r, { type: 'resolveTop' }, EXTRA); // the Oracle enters; its trigger goes on the stack
  r = reduce(r, { type: 'resolveTop' }, EXTRA);
  expect(r.outcome).toEqual({ result: 'won', reason: "Thassa's Oracle: devotion 4 ≥ 4 cards in your library." });
});

test("the opponent's Daze rule sees a custom land's spare mana", () => {
  const s = stateWith({ hand: ['Consider'], battlefield: ['Island', 'Test Pool'], library: ['A'] }, { oppHand: ['daze'] });
  const r = reduce(s, { type: 'cast', id: id(s, 'hand', 'Consider') }, EXTRA);
  expect(r.oppHand).toEqual(['daze']);
});

test('a fetchland finds a custom land by its subtypes', () => {
  const s = stateWith({ battlefield: ['Polluted Delta'], library: ['Test Pool', 'A'] });
  const r = reduce(s, { type: 'activate', id: id(s, 'battlefield', 'Polluted Delta'), ability: 'fetch' }, EXTRA);
  expect(r.pending?.options).toEqual([id(s, 'library', 'Test Pool')]);
});
