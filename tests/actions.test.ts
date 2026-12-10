import { describe, expect, test } from 'vitest';
import { pileRequirement, reduce } from '../src/actions';
import { deepFreeze, names, stateWith } from './helpers';

describe('free moves', () => {
  test('move to library defaults to top, at bottom works', () => {
    const s = stateWith({ hand: ['A', 'B'], library: ['X'] });
    const a = s.zones.hand[0]!.id, b = s.zones.hand[1]!.id;
    const s1 = reduce(s, { type: 'move', id: a, to: 'library' });
    expect(names(s1.zones.library)).toEqual(['A', 'X']);
    const s2 = reduce(s1, { type: 'move', id: b, to: 'library', at: 'bottom' });
    expect(names(s2.zones.library)).toEqual(['A', 'X', 'B']);
    expect(s2.zones.hand).toEqual([]);
  });

  test('move keeps card id and clears tapped when leaving battlefield', () => {
    const s = stateWith({ battlefield: ['Underground Sea'] });
    const id = s.zones.battlefield[0]!.id;
    const s1 = reduce(reduce(s, { type: 'tap', id, tapped: true }), { type: 'move', id, to: 'hand' });
    expect(s1.zones.hand[0]).toEqual({ id, name: 'Underground Sea', tapped: false });
  });

  test('move to other zones appends at the end', () => {
    const s = stateWith({ hand: ['A'], graveyard: ['G'] });
    const s1 = reduce(s, { type: 'move', id: s.zones.hand[0]!.id, to: 'graveyard' });
    expect(names(s1.zones.graveyard)).toEqual(['G', 'A']);
  });

  test('draw takes from top', () => {
    const s = stateWith({ library: ['A', 'B', 'C'] });
    const s1 = reduce(s, { type: 'draw', n: 2 });
    expect(names(s1.zones.hand)).toEqual(['A', 'B']);
    expect(names(s1.zones.library)).toEqual(['C']);
  });

  test('drawing past the end of the library loses', () => {
    const s = stateWith({ library: ['A'] });
    const s1 = reduce(s, { type: 'draw', n: 2 });
    expect(names(s1.zones.hand)).toEqual(['A']);
    expect(s1.outcome).toEqual({ result: 'lost', reason: 'You drew from an empty library.' });
  });

  test('tap/untap', () => {
    const s = stateWith({ battlefield: ['Island'] });
    const id = s.zones.battlefield[0]!.id;
    expect(reduce(s, { type: 'tap', id, tapped: true }).zones.battlefield[0]!.tapped).toBe(true);
  });

  test('counter adjusts life and storm, storm not below 0', () => {
    const s = stateWith({}, { life: 10, storm: 1 });
    expect(reduce(s, { type: 'counter', field: 'life', delta: -12 }).life).toBe(-2);
    expect(reduce(s, { type: 'counter', field: 'storm', delta: -5 }).storm).toBe(0);
  });

  test('mana never below 0, emptyMana clears the pool', () => {
    const s = stateWith({});
    const s1 = reduce(s, { type: 'mana', color: 'B', delta: 3 });
    expect(s1.mana.B).toBe(3);
    expect(reduce(s1, { type: 'mana', color: 'B', delta: -9 }).mana.B).toBe(0);
    expect(reduce(s1, { type: 'emptyMana' }).mana).toEqual({ W: 0, U: 0, B: 0, R: 0, G: 0, C: 0 });
  });

  test('reduce does not mutate input', () => {
    const s = deepFreeze(stateWith({ hand: ['A'], library: ['X', 'Y'], stack: ['Doomsday'], battlefield: ['Island'] }, { life: 20 }));
    expect(() => {
      reduce(s, { type: 'move', id: s.zones.hand[0]!.id, to: 'graveyard' });
      reduce(s, { type: 'draw' });
      reduce(s, { type: 'tap', id: s.zones.battlefield[0]!.id, tapped: true });
      reduce(s, { type: 'counter', field: 'life', delta: -1 });
      reduce(s, { type: 'lockPile', pile: s.zones.library.map((c) => c.id) });
    }).not.toThrow();
  });

  test('unknown card id throws', () => {
    expect(() => reduce(stateWith({}), { type: 'move', id: 'nope', to: 'hand' })).toThrow();
  });
});

describe('lockPile (Doomsday resolving)', () => {
  const lib = ['A', 'B', 'C', 'D', 'E', 'F', 'G'];

  test('pileRequirement is min(5, pool)', () => {
    expect(pileRequirement(stateWith({ library: lib }))).toBe(5);
    expect(pileRequirement(stateWith({ library: ['A'], graveyard: ['B', 'C'] }))).toBe(3);
  });

  test('orders library, exiles the rest of library and graveyard, moves Doomsday to graveyard', () => {
    const s = stateWith({ library: lib, graveyard: ['Brainstorm', 'Ponder'], stack: ['Doomsday'], exile: ['Z'] }, { life: 20 });
    const byName = (n: string) => [...s.zones.library, ...s.zones.graveyard].find((c) => c.name === n)!.id;
    const pile = ['Ponder', 'C', 'A', 'G', 'B'].map(byName);
    const s1 = reduce(s, { type: 'lockPile', pile });
    expect(names(s1.zones.library)).toEqual(['Ponder', 'C', 'A', 'G', 'B']);
    expect(names(s1.zones.graveyard)).toEqual(['Doomsday']);
    expect(names(s1.zones.exile).sort()).toEqual(['Brainstorm', 'D', 'E', 'F', 'Z']);
    expect(s1.zones.stack).toEqual([]);
    expect(s1.pileLocked).toBe(true);
  });

  test.each([[20, 10], [15, 7], [1, 0], [0, 0]])('halves life rounded up: %i → %i', (life, after) => {
    const s = stateWith({ library: lib, stack: ['Doomsday'] }, { life });
    expect(reduce(s, { type: 'lockPile', pile: s.zones.library.slice(0, 5).map((c) => c.id) }).life).toBe(after);
  });

  test('pool of 3 needs exactly 3', () => {
    const s = stateWith({ library: ['A'], graveyard: ['B', 'C'], stack: ['Doomsday'] });
    const ids = [...s.zones.library, ...s.zones.graveyard].map((c) => c.id);
    expect(() => reduce(s, { type: 'lockPile', pile: ids.slice(0, 2) })).toThrow();
    expect(names(reduce(s, { type: 'lockPile', pile: ids }).zones.library)).toEqual(['A', 'B', 'C']);
  });

  test('two copies of the same card keep both', () => {
    const s = stateWith({ library: ['Street Wraith', 'Street Wraith', 'A', 'B', 'C', 'D'], stack: ['Doomsday'] });
    const ids = s.zones.library.slice(0, 5).map((c) => c.id);
    expect(names(reduce(s, { type: 'lockPile', pile: ids }).zones.library)).toEqual(['Street Wraith', 'Street Wraith', 'A', 'B', 'C']);
  });

  test('rejects wrong count, duplicate id, id outside pool, no Doomsday on stack, already locked', () => {
    const s = stateWith({ library: lib, hand: ['H'], stack: ['Doomsday'] });
    const ids = s.zones.library.map((c) => c.id);
    expect(() => reduce(s, { type: 'lockPile', pile: ids.slice(0, 4) })).toThrow();
    expect(() => reduce(s, { type: 'lockPile', pile: [ids[0]!, ids[0]!, ids[1]!, ids[2]!, ids[3]!] })).toThrow();
    expect(() => reduce(s, { type: 'lockPile', pile: [s.zones.hand[0]!.id, ...ids.slice(0, 4)] })).toThrow();
    const noDd = stateWith({ library: lib });
    expect(() => reduce(noDd, { type: 'lockPile', pile: noDd.zones.library.slice(0, 5).map((c) => c.id) })).toThrow();
    const locked = reduce(s, { type: 'lockPile', pile: ids.slice(0, 5) });
    expect(() => reduce({ ...locked, zones: { ...locked.zones, stack: s.zones.stack } }, { type: 'lockPile', pile: ids.slice(0, 5) })).toThrow();
  });
});
