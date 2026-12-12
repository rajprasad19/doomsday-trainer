import { expect, test } from 'vitest';
import { reduce } from '../src/actions';
import { petalPlan } from '../src/engine/play';
import type { GameState } from '../src/state';
import { names, stateWith } from './helpers';

const ORACLE = "Thassa's Oracle";
const id = (s: GameState, zone: keyof GameState['zones'], name: string) => s.zones[zone].find((c) => c.name === name)!.id;
const ids = (s: GameState, name: string) => s.zones.battlefield.filter((c) => c.name === name).map((c) => c.id);
/** Tap every permanent named in `names`. */
const tapAll = (s: GameState, ...tapped: string[]) => {
  for (const c of s.zones.battlefield) if (tapped.includes(c.name)) c.tapped = true;
  return s;
};

test("s13: lands all tapped, the Oracle needs both Petals, blue", () => {
  const s = tapAll(stateWith({ hand: [ORACLE], battlefield: ['Underground Sea', 'Underground Sea', 'Island', 'Lotus Petal', 'Lotus Petal'], library: ['A', 'B'] }, { pileLocked: true }), 'Underground Sea', 'Island');
  const [p1, p2] = ids(s, 'Lotus Petal');
  expect(petalPlan(s, id(s, 'hand', ORACLE))).toEqual([{ id: p1, color: 'U' }, { id: p2, color: 'U' }]);
});

test('s15: one untapped Sea, the Oracle needs one Petal', () => {
  const s = stateWith({ hand: [ORACLE], battlefield: ['Underground Sea', 'Lotus Petal', 'Lotus Petal'] }, { pileLocked: true });
  expect(petalPlan(s, id(s, 'hand', ORACLE))).toEqual([{ id: ids(s, 'Lotus Petal')[0], color: 'U' }]);
});

test('a Petal makes the colour the cost lacks', () => {
  const s = stateWith({ hand: ['Dark Ritual'], battlefield: ['Island', 'Lotus Petal'] }, { pileLocked: true });
  expect(petalPlan(s, id(s, 'hand', 'Dark Ritual'))).toEqual([{ id: ids(s, 'Lotus Petal')[0], color: 'B' }]);
});

test('lands enough: no Petal', () => {
  const s = stateWith({ hand: [ORACLE], battlefield: ['Island', 'Island', 'Lotus Petal'] }, { pileLocked: true });
  expect(petalPlan(s, id(s, 'hand', ORACLE))).toEqual([]);
});

test("no plan when the cast fails for another reason (a sorcery at the opponent's end step)", () => {
  const s = stateWith({ hand: ['Ponder'], battlefield: ['Lotus Petal'] }, { pileLocked: true, step: 'oppEnd' });
  expect(petalPlan(s, id(s, 'hand', 'Ponder'))).toBeUndefined();
});

test("no plan from Lion's Eye Diamond, or from too few Petals", () => {
  const led = stateWith({ hand: [ORACLE], battlefield: ["Lion's Eye Diamond"] }, { pileLocked: true });
  expect(petalPlan(led, id(led, 'hand', ORACLE))).toBeUndefined();
  const one = stateWith({ hand: [ORACLE], battlefield: ['Lotus Petal'] }, { pileLocked: true });
  expect(petalPlan(one, id(one, 'hand', ORACLE))).toBeUndefined();
});

test('casting with petals sacrifices them first, in one action, with no mark', () => {
  const s = stateWith({ hand: [ORACLE], battlefield: ['Lotus Petal', 'Lotus Petal'], library: ['A'] }, { pileLocked: true });
  const petals = petalPlan(s, id(s, 'hand', ORACLE))!;
  const r = reduce(s, { type: 'cast', id: id(s, 'hand', ORACLE), petals });
  expect(names(r.zones.graveyard)).toEqual(['Lotus Petal', 'Lotus Petal']);
  expect(names(r.zones.stack)).toEqual([ORACLE]);
  expect(r.zones.battlefield).toEqual([]);
  expect(r.overrides).toBeUndefined();
});

test('petals must name untapped Lotus Petals', () => {
  const s = stateWith({ hand: [ORACLE], battlefield: ['Island', 'Island'] }, { pileLocked: true });
  expect(() => reduce(s, { type: 'cast', id: id(s, 'hand', ORACLE), petals: [{ id: ids(s, 'Island')[0]!, color: 'U' }] })).toThrow('Lotus Petal');
});
