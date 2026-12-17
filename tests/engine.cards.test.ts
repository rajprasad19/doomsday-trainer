import { expect, test } from 'vitest';
import { reduce } from '../src/actions';
import type { GameState } from '../src/state';
import { names, stateWith } from './helpers';

// Each test quotes the clause of the card's data.ts text that it checks.

const id = (s: GameState, zone: keyof GameState['zones'], name: string) => s.zones[zone].find((c) => c.name === name)!.id;
/** Put `name` on the stack (as if cast for free) and resolve it. */
function resolve(name: string, zones: Parameters<typeof stateWith>[0], patch: Partial<GameState> = {}): GameState {
  const s = stateWith({ ...zones, hand: [...(zones.hand ?? []), name] }, patch);
  return reduce(reduce(s, { type: 'cast', id: id(s, 'hand', name), force: true }), { type: 'resolveTop' });
}

test('Gitaxian Probe: "Look at target player\'s hand. Draw a card."', () => {
  // A spare Island, so their Daze stays in hand.
  const r = resolve('Gitaxian Probe', { library: ['A'], battlefield: ['Island'] }, { oppHand: ['force', 'daze'] });
  expect(r.log).toContain('Their hand: Force of Will, Daze.');
  expect(names(r.zones.hand)).toEqual(['A']);
  expect(names(r.zones.graveyard)).toEqual(['Gitaxian Probe']);
  expect(resolve('Gitaxian Probe', { library: ['A'] }).log).toContain('Their hand: nothing.');
});

test('Predict: "Choose a card name … mills a card … draw two cards. Otherwise, you draw a card."', () => {
  const r = resolve('Predict', { library: ['Ponder', 'A', 'B'], graveyard: ['Brainstorm'] });
  expect(r.pending).toEqual(expect.objectContaining({ kind: 'name', options: ['A', 'B', 'Brainstorm', 'Ponder'], min: 1, max: 1 }));
  const hit = reduce(r, { type: 'choose', picks: ['Ponder'] });
  expect(names(hit.zones.hand)).toEqual(['A', 'B']);
  expect(names(hit.zones.graveyard)).toEqual(['Brainstorm', 'Ponder', 'Predict']);
  const miss = reduce(r, { type: 'choose', picks: ['A'] });
  expect(names(miss.zones.hand)).toEqual(['A']);
});

test('Ideas Unbound: "Draw three cards. At the beginning of the next end step, discard three cards."', () => {
  const r = resolve('Ideas Unbound', { library: ['A', 'B', 'C', 'D'] });
  expect(names(r.zones.hand)).toEqual(['A', 'B', 'C']);
  expect(r.log).toContain('Discard three cards at the beginning of the next end step.');
});

test('Deep Analysis: "draws two cards. Flashback—{1}{U}, Pay 3 life."', () => {
  const r = resolve('Deep Analysis', { library: ['A', 'B', 'C', 'D'], battlefield: ['Island', 'Swamp'] });
  expect(names(r.zones.hand)).toEqual(['A', 'B']);
  expect(names(r.zones.graveyard)).toEqual(['Deep Analysis']);
  const fb = reduce(r, { type: 'cast', id: id(r, 'graveyard', 'Deep Analysis'), mode: 'flashback' });
  expect(fb.life).toBe(17);
  expect(fb.zones.battlefield.every((c) => c.tapped)).toBe(true);
  expect(fb.zones.graveyard).toEqual([]);
  const done = reduce(fb, { type: 'resolveTop' });
  expect(names(done.zones.hand)).toEqual(['A', 'B', 'C', 'D']);
  expect(names(done.zones.exile)).toEqual(['Deep Analysis']);
});

test('Personal Tutor: "Search your library for a sorcery card … shuffle and put that card on top."', () => {
  // Doomsday is a sorcery: Personal Tutor can find it.
  const r = resolve('Personal Tutor', { library: ['Island', 'Doomsday', 'Ponder', "Night's Whisper"] });
  expect(r.pending).toEqual(expect.objectContaining({ kind: 'pick', options: [id(r, 'library', 'Doomsday'), id(r, 'library', 'Ponder'), id(r, 'library', "Night's Whisper")], min: 0, max: 1 }));
  const done = reduce(r, { type: 'choose', picks: [id(r, 'library', "Night's Whisper")] });
  expect(done.zones.library[0]!.name).toBe("Night's Whisper");
  expect(names(done.zones.library).sort()).toEqual(['Doomsday', 'Island', "Night's Whisper", 'Ponder']);
  expect(names(done.zones.graveyard)).toEqual(['Personal Tutor']);
});

test('Edge of Autumn: "If you control four or fewer lands, search … basic land … onto the battlefield tapped, then shuffle."', () => {
  const r = resolve('Edge of Autumn', { library: ['Underground Sea', 'Island', 'Ponder'], battlefield: ['Swamp'] });
  expect(r.pending?.options).toEqual([id(r, 'library', 'Island')]);
  const done = reduce(r, { type: 'choose', picks: [id(r, 'library', 'Island')] });
  expect(done.zones.battlefield).toEqual([expect.objectContaining({ name: 'Swamp' }), expect.objectContaining({ name: 'Island', tapped: true })]);
  expect(names(done.zones.graveyard)).toEqual(['Edge of Autumn']);
  const many = resolve('Edge of Autumn', { library: ['Island'], battlefield: ['Swamp', 'Swamp', 'Swamp', 'Swamp', 'Swamp'] });
  expect(many.pending).toBeUndefined();
  expect(names(many.zones.library)).toEqual(['Island']);
});

test('Cabal Ritual: "Add {B}{B}{B}. Threshold — Add {B}{B}{B}{B}{B} instead if seven or more cards are in your graveyard."', () => {
  expect(resolve('Cabal Ritual', { graveyard: ['A', 'B', 'C', 'D', 'E', 'F'] }).mana.B).toBe(3);
  expect(resolve('Cabal Ritual', { graveyard: ['A', 'B', 'C', 'D', 'E', 'F', 'G'] }).mana.B).toBe(5);
});

test('Duress: "You choose a noncreature, nonland card from it. That player discards that card."', () => {
  const r = resolve('Duress', { battlefield: ['Island'] }, { oppHand: ['force', 'daze', 'force'] });
  expect(r.pending).toEqual(expect.objectContaining({ kind: 'pick', options: ['force', 'daze'], min: 1, max: 1 }));
  const done = reduce(r, { type: 'choose', picks: ['force'] });
  expect(done.oppHand).toEqual(['daze', 'force']);
  expect(done.log).toContain('They discard Force of Will.');
  expect(done.life).toBe(20);
  const empty = resolve('Duress', {});
  expect(empty.pending).toBeUndefined();
  expect(empty.log).toContain('Their hand had nothing to take.');
});

test('Thoughtseize: "You choose a nonland card from it. That player discards that card. You lose 2 life."', () => {
  const r = resolve('Thoughtseize', {}, { oppHand: ['stifle'] });
  const done = reduce(r, { type: 'choose', picks: ['stifle'] });
  expect(done.oppHand).toEqual([]);
  expect(done.life).toBe(18);
});

test('Pact of Negation: "Counter target spell. … pay {3}{U}{U}. If you don\'t, you lose the game."', () => {
  const s = stateWith({ hand: ['Pact of Negation'], stack: [] });
  s.zones.stack.push({ id: 'o1', name: 'Counterspell', tapped: false, kind: 'opponent' });
  const r = reduce(reduce(s, { type: 'cast', id: id(s, 'hand', 'Pact of Negation'), targetId: 'o1' }), { type: 'resolveTop' });
  expect(r.zones.stack).toEqual([]);
  expect(names(r.zones.graveyard)).toEqual(['Pact of Negation']);
  expect(r.log).toContain('Pact: pay {3}{U}{U} next upkeep or lose. The drill ends before then.');
});

test('Force of Will: "Counter target spell." — a card goes to the graveyard', () => {
  const s = stateWith({ hand: ['Force of Will', 'Brainstorm'], stack: ['Ponder'] });
  const r = reduce(reduce(s, { type: 'cast', id: id(s, 'hand', 'Force of Will'), mode: 'alt', exileId: id(s, 'hand', 'Brainstorm'), targetId: id(s, 'stack', 'Ponder') }), { type: 'resolveTop' });
  expect(r.zones.stack).toEqual([]);
  expect(names(r.zones.graveyard)).toEqual(['Ponder', 'Force of Will']);
});

test('Daze: "Counter target spell unless its controller pays {1}." — they never pay', () => {
  const s = stateWith({ hand: ['Daze'], battlefield: ['Island'] });
  s.zones.stack.push({ id: 'o1', name: 'Stifle', tapped: false, kind: 'opponent' });
  const r = reduce(reduce(s, { type: 'cast', id: id(s, 'hand', 'Daze'), mode: 'alt', returnId: id(s, 'battlefield', 'Island'), targetId: 'o1' }), { type: 'resolveTop' });
  expect(r.zones.stack).toEqual([]);
  expect(r.log.filter((l) => l === "They don't pay for Daze.")).toHaveLength(1);
});

test('a counter whose target has left the stack fizzles', () => {
  const s = stateWith({ hand: ['Pact of Negation'] });
  const r = reduce(reduce(s, { type: 'cast', id: id(s, 'hand', 'Pact of Negation'), targetId: 'gone' }), { type: 'resolveTop' });
  expect(r.log).toContain('Pact of Negation had no target.');
  expect(names(r.zones.graveyard)).toEqual(['Pact of Negation']);
});

test('Undercity Sewers: "This land enters tapped. When this land enters, surveil 1."', () => {
  const s = stateWith({ hand: ['Undercity Sewers'], library: ['A', 'B'] });
  const r = reduce(s, { type: 'playLand', id: id(s, 'hand', 'Undercity Sewers') });
  expect(r.zones.battlefield).toEqual([expect.objectContaining({ name: 'Undercity Sewers', tapped: true })]);
  expect(r.pending).toEqual(expect.objectContaining({ kind: 'pick', options: [id(s, 'library', 'A')] }));
  const done = reduce(r, { type: 'choose', picks: [id(s, 'library', 'A')] });
  expect(names(done.zones.graveyard)).toEqual(['A']);
  expect(done.zones.stack).toEqual([]);
  // A plain land just enters untapped, and only lands can be played.
  const p = stateWith({ hand: ['Island', 'Ponder'] });
  expect(reduce(p, { type: 'playLand', id: id(p, 'hand', 'Island') }).zones.battlefield[0]!.tapped).toBe(false);
  expect(() => reduce(p, { type: 'playLand', id: id(p, 'hand', 'Ponder') })).toThrow('Only lands can be played.');
});

test('Flow State: "Look at the top three cards … Put one of them into your hand and the rest on the bottom … in any order."', () => {
  const r = resolve('Flow State', { library: ['A', 'B', 'C', 'D', 'E'] });
  expect(r.pending).toEqual(expect.objectContaining({ kind: 'pick', min: 1, max: 1 }));
  expect(r.pending!.options.map((o) => r.zones.library.find((c) => c.id === o)!.name)).toEqual(['A', 'B', 'C']);
  const kept = reduce(r, { type: 'choose', picks: [id(r, 'library', 'B')] });
  expect(names(kept.zones.hand)).toEqual(['B']);
  expect(kept.pending).toEqual(expect.objectContaining({ kind: 'order', min: 2, max: 2 }));
  // The first card picked ends up higher; the last picked is the very bottom.
  const done = reduce(kept, { type: 'choose', picks: [id(kept, 'library', 'C'), id(kept, 'library', 'A')] });
  expect(names(done.zones.library)).toEqual(['D', 'E', 'C', 'A']);
  expect(names(done.zones.graveyard)).toEqual(['Flow State']);
});

test('Flow State: "If there is an instant card and a sorcery card in your graveyard, instead put two of them into your hand"', () => {
  const r = resolve('Flow State', { library: ['A', 'B', 'C', 'D'], graveyard: ['Dark Ritual', 'Ponder'] });
  expect(r.pending).toEqual(expect.objectContaining({ kind: 'pick', min: 2, max: 2 }));
  const kept = reduce(r, { type: 'choose', picks: [id(r, 'library', 'A'), id(r, 'library', 'C')] });
  // One card left over: nothing to order.
  expect(kept.pending).toBeUndefined();
  expect(names(kept.zones.hand)).toEqual(['A', 'C']);
  expect(names(kept.zones.library)).toEqual(['D', 'B']);
  // Two instants and no sorcery: only one card.
  const one = resolve('Flow State', { library: ['A', 'B', 'C'], graveyard: ['Dark Ritual', 'Brainstorm'] });
  expect(one.pending).toEqual(expect.objectContaining({ min: 1, max: 1 }));
});

test('Flow State with fewer than three cards in the library looks at what is there', () => {
  const r = resolve('Flow State', { library: ['A'], graveyard: ['Dark Ritual', 'Ponder'] });
  expect(r.pending).toEqual(expect.objectContaining({ kind: 'pick', min: 1, max: 1 }));
  const done = reduce(r, { type: 'choose', picks: [id(r, 'library', 'A')] });
  expect(names(done.zones.hand)).toEqual(['A']);
  expect(done.zones.library).toEqual([]);
  const empty = resolve('Flow State', { library: [] });
  expect(empty.pending).toBeUndefined();
  expect(names(empty.zones.graveyard)).toEqual(['Flow State']);
});

test('Personal Tutor can find Flow State (a sorcery)', () => {
  const r = resolve('Personal Tutor', { library: ['Island', 'Flow State', 'Doomsday'] });
  expect(r.pending!.options.map((o) => r.zones.library.find((c) => c.id === o)!.name)).toEqual(['Flow State', 'Doomsday']);
});
