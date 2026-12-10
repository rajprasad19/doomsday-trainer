import { describe, expect, test } from 'vitest';
import { nextRandom, reduce } from '../src/actions';
import { parseDecklist } from '../src/decklist';
import { DEFAULT_LIST_TEXT } from '../src/defaultList';
import { buildFromTemplate } from '../src/scenarios/build';
import { dealRandomSpot } from '../src/scenarios/random';
import { STARTER_SCENARIOS } from '../src/scenarios/starter';
import { names, stateWith } from './helpers';

const deck = () => parseDecklist(DEFAULT_LIST_TEXT);

describe('engine state', () => {
  test('startTurn untaps, empties the pool, resets storm and draws one', () => {
    const s = stateWith({ library: ['Consider', 'Brainstorm'], battlefield: ['Island'] }, { storm: 2, step: 'oppEnd' });
    s.zones.battlefield[0]!.tapped = true;
    s.mana.U = 1;
    const n = reduce(s, { type: 'startTurn' });
    expect(n.step).toBe('main');
    expect(n.storm).toBe(0);
    expect(n.mana.U).toBe(0);
    expect(n.zones.battlefield[0]!.tapped).toBe(false);
    expect(names(n.zones.hand)).toEqual(['Consider']);
  });

  test('drawing from an empty library loses the game', () => {
    const n = reduce(stateWith({ library: [] }), { type: 'draw' });
    expect(n.outcome).toEqual({ result: 'lost', reason: 'You drew from an empty library.' });
  });

  test('startTurn with an empty library loses', () => {
    const n = reduce(stateWith({ library: [] }, { step: 'oppEnd' }), { type: 'startTurn' });
    expect(n.outcome?.result).toBe('lost');
  });

  test('life at 0 loses', () => {
    const n = reduce(stateWith({}, { life: 1 }), { type: 'counter', field: 'life', delta: -1 });
    expect(n.outcome).toEqual({ result: 'lost', reason: 'Your life reached 0.' });
  });

  test('no actions after the game is over', () => {
    const s = stateWith({ library: ['Island'] }, { outcome: { result: 'won', reason: 'x' } });
    expect(() => reduce(s, { type: 'draw' })).toThrow('The game is over.');
  });

  test('only choose is allowed while a choice is pending', () => {
    const s = stateWith({ library: ['Island'] }, { pending: { kind: 'yesno', prompt: '?', options: ['yes', 'no'], min: 1, max: 1 } });
    expect(() => reduce(s, { type: 'draw' })).toThrow('Finish the current choice first.');
  });

  test('templates give the opponent their interactions as a hand', () => {
    const r = buildFromTemplate(STARTER_SCENARIOS.find((t) => t.id === 's09')!, deck());
    expect(r.ok && r.state.oppHand).toEqual(['stifle']);
    const none = buildFromTemplate(STARTER_SCENARIOS.find((t) => t.id === 's01')!, deck());
    expect(none.ok && none.state.oppHand).toEqual([]);
  });

  test('random spots give the opponent the chosen interactions and the spot seed', () => {
    const r = dealRandomSpot(deck(), 42, { interaction: ['force', 'daze'] });
    expect(r.ok && r.state.oppHand).toEqual(['force', 'daze']);
    expect(r.ok && r.state.seed).toBe(42);
  });

  test('nextRandom is deterministic per seed and advances it', () => {
    const a = stateWith({}, { seed: 7 });
    const b = stateWith({}, { seed: 7 });
    const x = nextRandom(a);
    expect(x).toBe(nextRandom(b));
    expect(x).toBeGreaterThanOrEqual(0);
    expect(x).toBeLessThan(1);
    expect(a.seed).not.toBe(7);
  });
});
