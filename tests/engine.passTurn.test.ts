import { describe, expect, test } from 'vitest';
import { canPassTurn, reduce } from '../src/actions';
import { castCheck } from '../src/engine/play';
import { applyAction, initHistory, undo } from '../src/history';
import { stateWith } from './helpers';

const SORCERY_TIMING = "Sorceries can't be cast at the opponent's end step.";
/** A locked pile in your main phase, with the right to pass once. */
const ready = (patch = {}) => stateWith(
  { library: ['A', 'B', 'C', 'D', 'E'], battlefield: ['Island'] },
  { pileLocked: true, canPass: true, storm: 2, mana: { W: 0, U: 1, B: 2, R: 0, G: 0, C: 0 }, ...patch },
);

test('Doomsday is a sorcery: it cannot be cast on the opponent\'s turn', () => {
  const s = stateWith({ hand: ['Doomsday'], battlefield: ['Underground Sea'] }, { step: 'oppEnd', mana: { W: 0, U: 0, B: 3, R: 0, G: 0, C: 0 } });
  expect(castCheck(s, s.zones.hand[0]!.id).problems).toContain(SORCERY_TIMING);
  const main = { ...s, step: 'main' as const };
  expect(castCheck(main, s.zones.hand[0]!.id).ok).toBe(true);
});

describe('canPassTurn', () => {
  test('true for a locked pile, an empty stack, your main phase and the right to pass', () => {
    expect(canPassTurn(ready())).toBe(true);
  });
  test.each([
    ['before lock-in', { pileLocked: false }],
    ['on the opponent\'s turn', { step: 'oppEnd' }],
    ['without the right to pass', { canPass: false }],
    ['when the drill never gave it', { canPass: undefined }],
    ['while a choice is pending', { pending: { kind: 'pick', prompt: 'Pick', options: ['A'], min: 1, max: 1 } }],
    ['after the game ended', { outcome: { result: 'won', reason: '' } }],
  ])('false %s', (_label, patch) => {
    expect(canPassTurn(ready(patch))).toBe(false);
  });
  test('false with a spell on the stack', () => {
    const s = ready();
    s.zones.stack = [{ id: 'x1', name: 'Consider', tapped: false }];
    expect(canPassTurn(s)).toBe(false);
  });
});

describe('passTurn', () => {
  test('moves to the opponent\'s turn, empties the pool, resets storm and uses up the pass', () => {
    const n = reduce(ready(), { type: 'passTurn' });
    expect(n.step).toBe('oppEnd');
    expect(n.storm).toBe(0);
    expect(Object.values(n.mana).every((v) => v === 0)).toBe(true);
    expect(n.canPass).toBe(false);
    expect(n.log.at(-1)).toContain('You pass the turn.');
    expect(n.zones.library).toHaveLength(5);
  });
  test('is refused when passing isn\'t allowed', () => {
    expect(() => reduce(ready({ canPass: false }), { type: 'passTurn' })).toThrow("You can't pass the turn now.");
  });
  test('undo after passing restores your main phase, storm and the right to pass', () => {
    const h = undo(applyAction(initHistory(ready()), { type: 'passTurn' }));
    expect(h.present.step).toBe('main');
    expect(h.present.storm).toBe(2);
    expect(h.present.canPass).toBe(true);
  });
});

test('startTurn clears the land-drop note and keeps the others', () => {
  const s = stateWith({ library: ['A'] }, { step: 'oppEnd', notes: ['Land drop used this turn.', 'Opponent at 3 life.'] });
  expect(reduce(s, { type: 'startTurn' }).notes).toEqual(['Opponent at 3 life.']);
});
