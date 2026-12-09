import { expect, test } from 'vitest';
import { applyAction, initHistory, resetHistory, undo } from '../src/history';
import { names, stateWith } from './helpers';

test('undo restores previous', () => {
  const h = initHistory(stateWith({ library: ['A', 'B'] }));
  const h1 = applyAction(h, { type: 'draw' });
  expect(names(undo(h1).present.zones.hand)).toEqual([]);
});

test('undo after lockPile restores zones and life', () => {
  const s = stateWith({ library: ['A', 'B', 'C', 'D', 'E', 'F'], graveyard: ['G'], stack: ['Doomsday'] }, { life: 18 });
  const h = applyAction(initHistory(s), { type: 'lockPile', pile: s.zones.library.slice(1, 6).map((c) => c.id) });
  expect(h.present.life).toBe(9);
  const back = undo(h).present;
  expect(back).toEqual(s);
});

test('reset returns initial', () => {
  const s = stateWith({ library: ['A', 'B'] });
  const h = applyAction(applyAction(initHistory(s), { type: 'draw' }), { type: 'draw' });
  const r = resetHistory(h);
  expect(r.present).toEqual(s);
  expect(r.past).toEqual([]);
});

test('undo on empty past is a no-op', () => {
  const h = initHistory(stateWith({}));
  expect(undo(h)).toBe(h);
});
