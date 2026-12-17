import { describe, expect, test } from 'vitest';
import { parseDecklist } from '../src/decklist';
import { DEFAULT_LIST_TEXT } from '../src/defaultList';
import { blackManaAvailable } from '../src/mana';
import { castCheck } from '../src/engine/play';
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

  test('respects fixed pass and interaction options', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const yes = dealRandomSpot(deck, seed, { pass: true, interaction: ['stifle'] });
      const no = dealRandomSpot(deck, seed, { pass: false });
      if (!yes.ok || !no.ok) throw new Error('expected a spot');
      expect(yes.state.canPass).toBe(true);
      expect(yes.state.interaction).toEqual(['stifle']);
      expect(no.state.canPass ?? false).toBe(false);
    }
  });

  test('every spot starts in your main phase, where Doomsday can be cast', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const r = dealRandomSpot(deck, seed);
      if (!r.ok) throw new Error(r.reason);
      expect(r.state.step).toBe('main');
      const dd = r.state.zones.hand.find((c) => c.name === 'Doomsday')!;
      expect(castCheck(r.state, dd.id).problems).not.toContain("Sorceries can't be cast at the opponent's end step.");
    }
  });

  test('random pass is dealt both ways', () => {
    const passes = new Set<boolean>();
    for (let seed = 1; seed <= 40; seed++) {
      const r = dealRandomSpot(deck, seed);
      if (r.ok) passes.add(r.state.canPass ?? false);
    }
    expect([...passes].sort()).toEqual([false, true]);
  });

  test('a spot code deals the same cards whatever the pass choice', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const deals = [true, false, 'random' as const].map((pass) => dealRandomSpot(deck, seed, { pass }));
      const zones = deals.map((r) => (r.ok ? JSON.stringify([r.state.zones, r.state.life, r.state.interaction]) : r.reason));
      expect(new Set(zones).size).toBe(1);
    }
  });
});
