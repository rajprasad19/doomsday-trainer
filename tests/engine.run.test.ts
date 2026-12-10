import { describe, expect, test } from 'vitest';
import { reduce } from '../src/actions';
import { scriptFor } from '../src/engine/scripts';
import { startResolving } from '../src/engine/run';
import { applyAction, initHistory, resetHistory, undo } from '../src/history';
import type { GameState, Zone } from '../src/state';
import { names, stateWith } from './helpers';

/** Put `card` alone on the stack with the given zones and start resolving it. */
function resolve(card: string, zones: Partial<Record<Zone, string[]>> = {}): GameState {
  const s = stateWith({ ...zones, stack: [card] });
  startResolving(s, s.zones.stack[0]!.id, card);
  return s;
}
const ids = (s: GameState, z: Zone) => s.zones[z].map((c) => c.id);
const choose = (s: GameState, picks: string[]) => reduce(s, { type: 'choose', picks });

describe('scripts', () => {
  test('scriptFor ignores case and accents', () => {
    expect(scriptFor("night's whisper")).toBeDefined();
    expect(scriptFor('Not A Card')).toBeUndefined();
  });

  test('Dark Ritual adds BBB and goes to the graveyard', () => {
    const s = resolve('Dark Ritual');
    expect(s.mana.B).toBe(3);
    expect(names(s.zones.graveyard)).toEqual(['Dark Ritual']);
    expect(s.zones.stack).toHaveLength(0);
    expect(s.resolving).toBeUndefined();
  });

  test("Night's Whisper draws two and loses two life", () => {
    const s = resolve("Night's Whisper", { library: ['A', 'B', 'C'] });
    expect(names(s.zones.hand)).toEqual(['A', 'B']);
    expect(s.life).toBe(18);
  });
});

describe('choices', () => {
  test('Consider pauses to surveil, then draws', () => {
    const s = resolve('Consider', { library: ['Street Wraith', "Thassa's Oracle"] });
    expect(s.pending).toMatchObject({ kind: 'pick', options: [ids(s, 'library')[0]], min: 0, max: 1 });
    const kept = choose(s, []);
    expect(names(kept.zones.hand)).toEqual(['Street Wraith']);
    const binned = choose(s, [ids(s, 'library')[0]!]);
    expect(names(binned.zones.graveyard)).toEqual(['Street Wraith', 'Consider']);
    expect(names(binned.zones.hand)).toEqual(["Thassa's Oracle"]);
    expect(binned.pending).toBeUndefined();
  });

  test('Consider with an empty library skips the surveil and loses on the draw', () => {
    const s = resolve('Consider');
    expect(s.pending).toBeUndefined();
    expect(s.outcome?.result).toBe('lost');
  });

  test('Brainstorm draws three, then puts two back in the chosen order', () => {
    const s = resolve('Brainstorm', { library: ['A', 'B', 'C', 'D'], hand: ['X'] });
    expect(s.pending).toMatchObject({ kind: 'order', min: 2, max: 2 });
    expect(s.pending!.options).toHaveLength(4);
    const [x, a] = [s.zones.hand.find((c) => c.name === 'X')!.id, s.zones.hand.find((c) => c.name === 'A')!.id];
    const n = choose(s, [a, x]);
    expect(names(n.zones.library)).toEqual(['A', 'X', 'D']);
    expect(names(n.zones.hand).sort()).toEqual(['B', 'C']);
  });

  test('Ponder can reorder the top three', () => {
    const s = resolve('Ponder', { library: ['A', 'B', 'C', 'D'] });
    const [a, b, c] = ids(s, 'library');
    expect(s.pending).toMatchObject({ kind: 'order', options: [a, b, c, 'shuffle'] });
    const n = choose(s, [c!, a!, b!]);
    expect(names(n.zones.hand)).toEqual(['C']);
    expect(names(n.zones.library)).toEqual(['A', 'B', 'D']);
  });

  test('Ponder can shuffle instead, the same way every time for the same seed', () => {
    const s = resolve('Ponder', { library: ['A', 'B', 'C', 'D', 'E', 'F'] });
    const one = choose(s, ['shuffle']);
    const two = choose(s, ['shuffle']);
    expect(names(one.zones.hand)).toEqual(names(two.zones.hand));
    expect(one.zones.library).toHaveLength(5);
  });

  test('Ponder must name every card or shuffle', () => {
    const s = resolve('Ponder', { library: ['A', 'B', 'C', 'D'] });
    expect(() => choose(s, [ids(s, 'library')[0]!])).toThrow('Put all 3 cards in order, or shuffle.');
  });

  test('Preordain keeps the chosen cards on top and sends the rest to the bottom', () => {
    const s = resolve('Preordain', { library: ['A', 'B', 'C'] });
    const [a, b] = ids(s, 'library');
    expect(s.pending).toMatchObject({ kind: 'scry', options: [a, b], min: 0, max: 2 });
    const n = choose(s, [b!]);
    expect(names(n.zones.hand)).toEqual(['B']);
    expect(names(n.zones.library)).toEqual(['C', 'A']);
  });

  test('Opt scries one', () => {
    const s = resolve('Opt', { library: ['A', 'B'] });
    const n = choose(s, []);
    expect(names(n.zones.hand)).toEqual(['B']);
    expect(names(n.zones.library)).toEqual(['A']);
  });

  test('choices are validated', () => {
    const s = resolve('Brainstorm', { library: ['A', 'B', 'C'] });
    expect(() => choose(s, [s.zones.hand[0]!.id])).toThrow('Pick between 2 and 2 of the options.');
    expect(() => choose(s, ['nope', 'nada'])).toThrow('Pick between 2 and 2 of the options.');
    const one = s.zones.hand[0]!.id;
    expect(() => choose(s, [one, one])).toThrow('Pick between 2 and 2 of the options.');
  });

  test('choose with nothing pending is refused', () => {
    expect(() => choose(stateWith({}), [])).toThrow('Nothing to choose.');
  });
});

describe('undo and reset around choices', () => {
  test('Undo steps back one choice', () => {
    const s = resolve('Brainstorm', { library: ['A', 'B', 'C', 'D'] });
    const h0 = initHistory(s);
    const [a, b] = s.zones.hand.map((c) => c.id);
    const h1 = applyAction(h0, { type: 'choose', picks: [a!, b!] });
    expect(h1.present.pending).toBeUndefined();
    const back = undo(h1);
    expect(back.present.pending).toEqual(s.pending);
  });

  test('other actions are refused while a choice waits; Reset still works', () => {
    const s = resolve('Consider', { library: ['A', 'B'] });
    const h0 = initHistory(stateWith({ library: ['A'] }));
    const h1 = { ...h0, past: [h0.present], present: s };
    expect(() => applyAction(h1, { type: 'draw' })).toThrow('Finish the current choice first.');
    expect(resetHistory(h1).present.pending).toBeUndefined();
  });
});
