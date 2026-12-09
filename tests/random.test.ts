import { describe, expect, test } from 'vitest';
import { parseDecklist } from '../src/decklist';
import { DEFAULT_LIST_TEXT } from '../src/defaultList';
import { blackManaAvailable } from '../src/mana';
import { dealRandomSpot, seedFromCode } from '../src/scenarios/random';

const deck = parseDecklist(DEFAULT_LIST_TEXT);

describe('dealRandomSpot', () => {
  test('same seed and list → identical state', () => {
    expect(dealRandomSpot(deck, 1234)).toEqual(dealRandomSpot(deck, 1234));
    expect(dealRandomSpot(deck, 1234)).not.toEqual(dealRandomSpot(deck, 1235));
  });

  test('code round-trips through seedFromCode', () => {
    const r = dealRandomSpot(deck, 987654321);
    if (!r.ok) throw new Error(r.reason);
    expect(seedFromCode(r.code)).toBe(987654321);
    expect(seedFromCode('  ABC ')).toBe(parseInt('abc', 36));
    expect(seedFromCode('not a code!')).toBeUndefined();
    expect(seedFromCode('zzzzzzzz')).toBeUndefined(); // above 32 bits
  });

  test('over 500 seeds with the default list: Doomsday in hand, ≥3 black, 60 cards', () => {
    for (let seed = 1; seed <= 500; seed++) {
      const r = dealRandomSpot(deck, seed);
      if (!r.ok) throw new Error(`seed ${seed}: ${r.reason}`);
      const z = r.state.zones;
      expect(z.hand.some((c) => c.name === 'Doomsday'), `seed ${seed}`).toBe(true);
      expect(blackManaAvailable(r.state), `seed ${seed}`).toBeGreaterThanOrEqual(3);
      expect(Object.values(z).flat()).toHaveLength(60);
      expect(new Set(Object.values(z).flat().map((c) => c.id)).size).toBe(60);
      expect(z.stack).toEqual([]);
      expect(r.state.pileLocked).toBe(false);
      expect(r.state.interaction).not.toContain('none');
    }
  });

  test('list without Doomsday → ok:false', () => {
    const r = dealRandomSpot(parseDecklist('4 Brainstorm\n56 Underground Sea'), 1);
    expect(r).toEqual({ ok: false, reason: 'This list has no Doomsday.' });
  });

  test('list without enough black mana → ok:false', () => {
    const r = dealRandomSpot(parseDecklist('4 Doomsday\n2 Swamp\n54 Island'), 1);
    expect(r).toEqual({ ok: false, reason: "This list doesn't have enough black mana to cast Doomsday." });
  });

  test('respects fixed step and interaction options', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const r = dealRandomSpot(deck, seed, { step: 'oppEnd', interaction: ['stifle'] });
      if (!r.ok) throw new Error(r.reason);
      expect(r.state.step).toBe('oppEnd');
      expect(r.state.interaction).toEqual(['stifle']);
    }
  });
});
