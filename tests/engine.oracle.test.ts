import { expect, test } from 'vitest';
import { reduce } from '../src/actions';
import type { GameState } from '../src/state';
import { names, stateWith } from './helpers';

const id = (s: GameState, zone: keyof GameState['zones'], name: string) => s.zones[zone].find((c) => c.name === name)!.id;
const ids = (s: GameState, zone: keyof GameState['zones']) => s.zones[zone].map((c) => c.id);

/** Cast the Oracle with Islands and resolve it: the trigger is then on the stack. */
function oracleIn(zones: Parameters<typeof stateWith>[0]): GameState {
  const s = stateWith({ ...zones, hand: [...(zones.hand ?? []), "Thassa's Oracle"], battlefield: [...(zones.battlefield ?? []), 'Island', 'Island'] });
  return reduce(reduce(s, { type: 'cast', id: id(s, 'hand', "Thassa's Oracle") }), { type: 'resolveTop' });
}

test('resolving Doomsday asks for the pile, then locks it in', () => {
  const s = stateWith({
    hand: ['Doomsday'], battlefield: ['Swamp', 'Swamp', 'Swamp'],
    library: ['A', 'B', 'C', 'D'], graveyard: ['E', 'F', 'G'],
  });
  const r = reduce(reduce(s, { type: 'cast', id: id(s, 'hand', 'Doomsday') }), { type: 'resolveTop' });
  expect(r.pending).toEqual(expect.objectContaining({ kind: 'pile', min: 5, max: 5 }));
  expect(r.pending!.options).toEqual([...ids(s, 'library'), ...ids(s, 'graveyard')]);
  const pile = ['E', 'A', 'B', 'F', 'C'].map((n) => r.zones.library.concat(r.zones.graveyard).find((c) => c.name === n)!.id);
  const done = reduce(r, { type: 'choose', picks: pile });
  expect(names(done.zones.library)).toEqual(['E', 'A', 'B', 'F', 'C']);
  expect(names(done.zones.graveyard)).toEqual(['Doomsday']);
  expect(names(done.zones.exile).sort()).toEqual(['D', 'G']);
  expect(done.zones.stack).toEqual([]);
  expect(done.life).toBe(10);
  expect(done.pileLocked).toBe(true);
  expect(done.resolving).toBeUndefined();
});

test('the v1 lockPile action still works', () => {
  const s = stateWith({ stack: ['Doomsday'], library: ['A', 'B', 'C', 'D', 'E', 'F'] });
  const done = reduce(s, { type: 'lockPile', pile: ids(s, 'library').slice(0, 5) });
  expect(names(done.zones.library)).toEqual(['A', 'B', 'C', 'D', 'E']);
  expect(names(done.zones.graveyard)).toEqual(['Doomsday']);
});

test('Oracle entering puts its trigger on the stack', () => {
  const r = oracleIn({ library: ['A', 'B'] });
  expect(names(r.zones.battlefield)).toContain("Thassa's Oracle");
  expect(r.zones.stack).toEqual([expect.objectContaining({ name: "Thassa's Oracle trigger", kind: 'trigger', source: id(r, 'battlefield', "Thassa's Oracle") })]);
  expect(r.outcome).toBeUndefined();
});

test('Oracle trigger wins with devotion 2 and library 2', () => {
  const r = reduce(oracleIn({ library: ['A', 'B'] }), { type: 'resolveTop' });
  expect(r.outcome).toEqual({ result: 'won', reason: "Thassa's Oracle: devotion 2 ≥ 2 cards in your library." });
  expect(r.pending).toBeUndefined();
  expect(r.zones.stack).toEqual([]);
});

test('Oracle trigger with devotion 2 and library 4 asks which card stays on top, no win', () => {
  const t = oracleIn({ library: ['A', 'B', 'C', 'D'] });
  const r = reduce(t, { type: 'resolveTop' });
  expect(r.pending).toEqual(expect.objectContaining({ kind: 'pick', options: ids(t, 'library').slice(0, 2), min: 0, max: 1 }));
  const done = reduce(r, { type: 'choose', picks: [id(t, 'library', 'B')] });
  expect(names(done.zones.library)).toEqual(['B', 'C', 'D', 'A']);
  expect(done.outcome).toBeUndefined();
  expect(done.zones.stack).toEqual([]);
  const none = reduce(r, { type: 'choose', picks: [] });
  expect(names(none.zones.library).slice(0, 2)).toEqual(['C', 'D']);
  expect(names(none.zones.library).slice(2).sort()).toEqual(['A', 'B']);
});

test('perfect pile: Oracle removed with the trigger on the stack still wins at library 0', () => {
  const t = oracleIn({});
  const gone = reduce(t, { type: 'move', id: id(t, 'battlefield', "Thassa's Oracle"), to: 'graveyard' });
  const r = reduce(gone, { type: 'resolveTop' });
  expect(r.outcome).toEqual({ result: 'won', reason: "Thassa's Oracle: devotion 0 ≥ 0 cards in your library." });
  // ...but with a card left, devotion 0 does nothing.
  const t2 = oracleIn({ library: ['A'] });
  const r2 = reduce(reduce(t2, { type: 'move', id: id(t2, 'battlefield', "Thassa's Oracle"), to: 'graveyard' }), { type: 'resolveTop' });
  expect(r2.outcome).toBeUndefined();
  expect(r2.pending).toBeUndefined();
});

test('two Oracles: devotion 4', () => {
  const s = stateWith({ battlefield: ["Thassa's Oracle", 'Island', 'Island'], hand: ["Thassa's Oracle"], library: ['A', 'B', 'C', 'D'] });
  const t = reduce(reduce(s, { type: 'cast', id: id(s, 'hand', "Thassa's Oracle") }), { type: 'resolveTop' });
  expect(reduce(t, { type: 'resolveTop' }).outcome?.reason).toBe("Thassa's Oracle: devotion 4 ≥ 4 cards in your library.");
});

test('drawing past the pile loses', () => {
  let s = stateWith({ stack: ['Doomsday'], library: ['A', 'B', 'C', 'D', 'E'] });
  s = reduce(s, { type: 'lockPile', pile: ids(s, 'library') });
  s = reduce(s, { type: 'draw', n: 5 });
  expect(s.outcome).toBeUndefined();
  expect(reduce(s, { type: 'draw' }).outcome).toEqual({ result: 'lost', reason: 'You drew from an empty library.' });
});
