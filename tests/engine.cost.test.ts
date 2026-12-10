import { describe, expect, test } from 'vitest';
import { reduce } from '../src/actions';
import { autoPay, devotionToBlue, landColors, parseCost, spareMana } from '../src/engine/cost';
import { stateWith } from './helpers';

const tapped = (s: ReturnType<typeof stateWith>) => s.zones.battlefield.filter((c) => c.tapped).map((c) => c.name);

describe('parseCost', () => {
  test('generic, colored, phyrexian and empty costs', () => {
    expect(parseCost('{3}{U}{U}')).toEqual({ generic: 3, colored: ['U', 'U'], phyrexian: [] });
    expect(parseCost('{U/P}')).toEqual({ generic: 0, colored: [], phyrexian: ['U'] });
    expect(parseCost('{B}{B}{B}')).toEqual({ generic: 0, colored: ['B', 'B', 'B'], phyrexian: [] });
    expect(parseCost('')).toEqual({ generic: 0, colored: [], phyrexian: [] });
    expect(parseCost('{0}')).toEqual({ generic: 0, colored: [], phyrexian: [] });
  });
});

describe('landColors', () => {
  test('duals make both colours, Cavern makes C by hand', () => {
    expect(landColors('Underground Sea')).toEqual(['U', 'B']);
    expect(landColors('Island')).toEqual(['U']);
    expect(landColors('Cavern of Souls')).toEqual(['C']);
  });
});

describe('autoPay', () => {
  const opts = { forCreature: false, phyrexianWithLife: false };

  test('uses the pool before lands', () => {
    const s = stateWith({ battlefield: ['Island'] });
    s.mana.U = 1;
    const r = autoPay(s, parseCost('{U}'), opts);
    expect(r.ok).toBe(true);
    expect(r.state.mana.U).toBe(0);
    expect(tapped(r.state)).toEqual([]);
  });

  test('taps an Island for U before an Underground Sea', () => {
    const s = stateWith({ battlefield: ['Underground Sea', 'Island'] });
    const r = autoPay(s, parseCost('{U}'), opts);
    expect(tapped(r.state)).toEqual(['Island']);
  });

  test('pays generic after colours, and fails without changing anything', () => {
    const s = stateWith({ battlefield: ['Underground Sea', 'Underground Sea'] });
    const r = autoPay(s, parseCost('{1}{B}{B}'), opts);
    expect(r.ok).toBe(false);
    expect(r.problem).toBe('Not enough mana: you need 1 more.');
    expect(tapped(r.state)).toEqual([]);
    const ok = autoPay(stateWith({ battlefield: ['Underground Sea', 'Underground Sea', 'Island'] }), parseCost('{1}{B}{B}'), opts);
    expect(ok.ok).toBe(true);
    expect(tapped(ok.state)).toHaveLength(3);
  });

  test('does not touch the original state', () => {
    const s = stateWith({ battlefield: ['Island'] });
    autoPay(s, parseCost('{U}'), opts);
    expect(s.zones.battlefield[0]!.tapped).toBe(false);
  });

  test('Cavern of Souls pays a coloured pip only for creatures, and says so', () => {
    const s = stateWith({ battlefield: ['Cavern of Souls', 'Underground Sea'] });
    const creature = autoPay(s, parseCost('{U}{U}'), { ...opts, forCreature: true });
    expect(creature.ok).toBe(true);
    expect(creature.usedCavern).toBe(true);
    expect(autoPay(s, parseCost('{U}{U}'), opts).ok).toBe(false);
  });

  test('Cavern pays generic for anything', () => {
    const r = autoPay(stateWith({ battlefield: ['Cavern of Souls', 'Island'] }), parseCost('{1}{U}'), opts);
    expect(r.ok).toBe(true);
    expect(r.usedCavern).toBe(false);
  });

  test('Phyrexian: mana when asked for mana, 2 life when asked for life', () => {
    const s = stateWith({ battlefield: ['Island'] });
    const mana = autoPay(s, parseCost('{U/P}'), opts);
    expect(tapped(mana.state)).toEqual(['Island']);
    expect(mana.state.life).toBe(20);
    const life = autoPay(s, parseCost('{U/P}'), { ...opts, phyrexianWithLife: true });
    expect(tapped(life.state)).toEqual([]);
    expect(life.state.life).toBe(18);
  });

  test('never sacrifices Lotus Petal or LED', () => {
    const r = autoPay(stateWith({ battlefield: ['Lotus Petal', "Lion's Eye Diamond"] }), parseCost('{B}'), opts);
    expect(r.ok).toBe(false);
  });
});

describe('devotion and spare mana', () => {
  test('devotion counts U pips on permanents', () => {
    expect(devotionToBlue(stateWith({ battlefield: ["Thassa's Oracle", 'Island'] }))).toBe(2);
    expect(devotionToBlue(stateWith({ battlefield: ["Thassa's Oracle", "Thassa's Oracle"], hand: ["Thassa's Oracle"] }))).toBe(4);
  });

  test('spareMana counts the pool and untapped sources, not Petal or LED', () => {
    const s = stateWith({ battlefield: ['Lotus Petal', 'Island', 'Underground Sea', "Lion's Eye Diamond"] });
    s.zones.battlefield[2]!.tapped = true;
    s.mana.B = 1;
    expect(spareMana(s)).toBe(2);
  });
});

describe('activate for mana', () => {
  test('taps a dual for the chosen colour', () => {
    const s = stateWith({ battlefield: ['Underground Sea'] });
    const id = s.zones.battlefield[0]!.id;
    const n = reduce(s, { type: 'activate', id, ability: 'mana', color: 'B' });
    expect(n.zones.battlefield[0]!.tapped).toBe(true);
    expect(n.mana.B).toBe(1);
    expect(() => reduce(s, { type: 'activate', id, ability: 'mana', color: 'R' })).toThrow("Underground Sea can't make that colour.");
  });

  test('a tapped land cannot be tapped again', () => {
    const s = stateWith({ battlefield: ['Island'] });
    s.zones.battlefield[0]!.tapped = true;
    expect(() => reduce(s, { type: 'activate', id: s.zones.battlefield[0]!.id, ability: 'mana', color: 'U' })).toThrow('Island is already tapped.');
  });
});
