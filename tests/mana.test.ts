import { expect, test } from 'vitest';
import { blackManaAvailable } from '../src/mana';
import { stateWith } from './helpers';

test('counts untapped B lands, floating B, petals in hand', () => {
  const s = stateWith({ battlefield: ['Underground Sea', 'Swamp', 'Island'], hand: ['Lotus Petal'] });
  s.zones.battlefield[1]!.tapped = true;
  s.mana.B = 1;
  expect(blackManaAvailable(s)).toBe(1 /* Sea */ + 1 /* floating */ + 1 /* Petal */);
});

test('Dark Ritual adds 2 each once there is any B', () => {
  expect(blackManaAvailable(stateWith({ battlefield: ['Swamp'], hand: ['Dark Ritual', 'Dark Ritual'] }))).toBe(5);
});

test('Ritual without any B source adds nothing', () => {
  expect(blackManaAvailable(stateWith({ battlefield: ['Island'], hand: ['Dark Ritual'] }))).toBe(0);
});

test("fetch lands and Lion's Eye Diamond don't count", () => {
  expect(blackManaAvailable(stateWith({ battlefield: ['Polluted Delta', "Lion's Eye Diamond"] }))).toBe(0);
});

test('a Lotus Petal already in play counts when untapped', () => {
  expect(blackManaAvailable(stateWith({ battlefield: ['Lotus Petal'] }))).toBe(1);
});

test("Cavern of Souls doesn't count: its colored mana only casts creatures", () => {
  expect(blackManaAvailable(stateWith({ battlefield: ['Cavern of Souls'] }))).toBe(0);
});
