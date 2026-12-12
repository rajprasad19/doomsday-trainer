import { expect, test } from 'vitest';
import { reduce, type Action } from '../src/actions';
import { applyAction, initHistory, undo } from '../src/history';
import type { GameState } from '../src/state';
import { stateWith } from './helpers';

const ORACLE = "Thassa's Oracle";
const id = (s: GameState, zone: keyof GameState['zones'], name: string) => s.zones[zone].find((c) => c.name === name)!.id;
const lines = (s: GameState, a: Action) => reduce(s, a).overrides ?? [];

test('Cast anyway is marked with the reason the cast was illegal', () => {
  const s = stateWith({ hand: [ORACLE], battlefield: ['Island'] }, { pileLocked: true });
  expect(lines(s, { type: 'cast', id: id(s, 'hand', ORACLE), force: true }))
    .toEqual(["Cast Thassa's Oracle without paying for it: Not enough mana: you need 1 more."]);
});

test('Flashback anyway is marked', () => {
  const s = stateWith({ graveyard: ['Deep Analysis'] }, { pileLocked: true });
  expect(lines(s, { type: 'cast', id: id(s, 'graveyard', 'Deep Analysis'), mode: 'flashback', force: true }))
    .toEqual(['Flashed back Deep Analysis without paying for it: Not enough mana: you need 2 more.']);
});

test('a legal cast, even with force, is not marked', () => {
  const s = stateWith({ hand: [ORACLE], battlefield: ['Island', 'Island'] }, { pileLocked: true });
  expect(reduce(s, { type: 'cast', id: id(s, 'hand', ORACLE) }).overrides).toBeUndefined();
  expect(reduce(s, { type: 'cast', id: id(s, 'hand', ORACLE), force: true }).overrides).toBeUndefined();
});

test('the sandbox tools that can help you are marked, one line per use', () => {
  const s = stateWith({ hand: ['Lotus Petal'], battlefield: ['Underground Sea'], library: ['A', 'B'] });
  const sea = id(s, 'battlefield', 'Underground Sea');
  const tapped = reduce(s, { type: 'tap', id: sea, tapped: true });
  expect(lines(s, { type: 'mana', color: 'U', delta: 1 })).toEqual(['Added U mana.']);
  expect(lines(s, { type: 'counter', field: 'life', delta: 1 })).toEqual(['Raised your life.']);
  expect(lines(s, { type: 'counter', field: 'storm', delta: 1 })).toEqual(['Changed storm.']);
  expect(lines(s, { type: 'counter', field: 'storm', delta: -1 })).toEqual(['Changed storm.']);
  expect(lines(s, { type: 'draw' })).toEqual(['Drew a card.']);
  expect(lines(tapped, { type: 'tap', id: sea, tapped: false })).toEqual(['Untapped Underground Sea.']);
  const petal = id(s, 'hand', 'Lotus Petal');
  expect(lines(s, { type: 'move', id: petal, to: 'battlefield' })).toEqual(['Moved Lotus Petal to the battlefield.']);
  expect(lines(s, { type: 'move', id: petal, to: 'library' })).toEqual(['Moved Lotus Petal to the top of your library.']);
  expect(lines(s, { type: 'move', id: petal, to: 'library', at: 'bottom' })).toEqual(['Moved Lotus Petal to the bottom of your library.']);
  expect(lines(s, { type: 'move', id: sea, to: 'hand' })).toEqual(['Moved Underground Sea to your hand.']);
  expect(lines(s, { type: 'move', id: sea, to: 'graveyard' })).toEqual(['Moved Underground Sea to your graveyard.']);
  expect(lines(s, { type: 'move', id: sea, to: 'exile' })).toEqual(['Moved Underground Sea to exile.']);
  expect(lines(s, { type: 'move', id: petal, to: 'stack' })).toEqual(['Moved Lotus Petal to the stack.']);
  const twice = reduce(reduce(s, { type: 'draw' }), { type: 'draw' });
  expect(twice.overrides).toEqual(['Drew a card.', 'Drew a card.']);
});

test('tools that cannot help you are not marked', () => {
  const s = stateWith({ battlefield: ['Underground Sea'] }, { life: 10 });
  const sea = id(s, 'battlefield', 'Underground Sea');
  for (const a of [
    { type: 'tap', id: sea, tapped: true },
    { type: 'emptyMana' },
    { type: 'counter', field: 'life', delta: -1 },
    { type: 'mana', color: 'U', delta: -1 },
  ] as Action[]) expect(reduce(s, a).overrides).toBeUndefined();
});

test('Undo takes the mark back with the action', () => {
  const h = applyAction(initHistory(stateWith({ library: ['A'] })), { type: 'mana', color: 'B', delta: 1 });
  expect(h.present.overrides).toEqual(['Added B mana.']);
  expect(undo(h).present.overrides).toBeUndefined();
});
