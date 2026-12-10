import { expect, test } from 'vitest';
import { reduce } from '../src/actions';
import { parseDecklist } from '../src/decklist';
import { DEFAULT_LIST_TEXT } from '../src/defaultList';
import { opponentOnStart } from '../src/engine/opponent';
import { applyAction, initHistory, undo } from '../src/history';
import { buildFromTemplate } from '../src/scenarios/build';
import { STARTER_SCENARIOS } from '../src/scenarios/starter';
import type { GameState } from '../src/state';
import { names, stateWith } from './helpers';

const ORACLE = "Thassa's Oracle";
const id = (s: GameState, zone: keyof GameState['zones'], name: string) => s.zones[zone].find((c) => c.name === name)!.id;
const cast = (s: GameState, name: string, extra: object = {}) => reduce(s, { type: 'cast', id: id(s, 'hand', name), ...extra });
const resolveTop = (s: GameState) => reduce(s, { type: 'resolveTop' });
const top = (s: GameState) => s.zones.stack[s.zones.stack.length - 1]!;
/** Oracle in hand with two Islands, plus whatever else. */
const withOracle = (zones: Parameters<typeof stateWith>[0], patch: Partial<GameState>) =>
  stateWith({ ...zones, hand: [ORACLE, ...(zones.hand ?? [])], battlefield: ['Island', 'Island', ...(zones.battlefield ?? [])] }, patch);

// ── 1. Discard ──
test('discard at the start takes the Oracle, else Force of Will, Daze or Pact', () => {
  const a = stateWith({ hand: ['Brainstorm', 'Force of Will', ORACLE] }, { oppHand: ['discard'] });
  opponentOnStart(a);
  expect(names(a.zones.hand)).toEqual(['Brainstorm', 'Force of Will']);
  expect(names(a.zones.graveyard)).toEqual([ORACLE]);
  expect(a.oppHand).toEqual([]);
  expect(a.log).toContain(`Opponent casts Discard: you discard ${ORACLE}.`);
  const b = stateWith({ hand: ['Brainstorm', 'Pact of Negation', 'Daze'] }, { oppHand: ['discard'] });
  opponentOnStart(b);
  expect(names(b.zones.graveyard)).toEqual(['Daze']);
  const c = stateWith({ hand: ['Brainstorm'] }, { oppHand: ['discard', 'force'] });
  opponentOnStart(c);
  expect(names(c.zones.hand)).toEqual(['Brainstorm']);
  expect(c.oppHand).toEqual(['force']);
  expect(c.log).toContain('Opponent casts Discard: nothing worth taking.');
});

test('the scenario builder runs the discard rule', () => {
  const t = { ...STARTER_SCENARIOS[0]!, hand: [ORACLE], interaction: ['discard' as const] };
  const r = buildFromTemplate(t, parseDecklist(DEFAULT_LIST_TEXT));
  if (!r.ok) throw new Error('expected ok');
  expect(r.state.zones.hand).toEqual([]);
  expect(names(r.state.zones.graveyard)).toContain(ORACLE);
});

// ── 2. Surgical Extraction ──
test('Surgical Extraction exiles Doomsday from the graveyard, every other Doomsday, and shuffles', () => {
  const s = stateWith({ hand: ['Doomsday', 'Doomsday'], battlefield: ['Swamp', 'Swamp', 'Swamp'], library: ['A', 'B', 'C', 'D', 'Doomsday'] }, { oppHand: ['surgical'] });
  const r = resolveTop(cast(s, 'Doomsday'));
  const lib = r.zones.library.map((c) => c.id);
  const locked = reduce(r, { type: 'choose', picks: lib });
  expect(top(locked)).toEqual(expect.objectContaining({ kind: 'opponent', name: 'Surgical Extraction', target: id(locked, 'graveyard', 'Doomsday') }));
  expect(locked.log).toContain('Opponent casts Surgical Extraction on Doomsday.');
  const done = resolveTop(locked);
  expect(names(done.zones.exile).filter((n) => n === 'Doomsday')).toHaveLength(3);
  expect(done.zones.hand).toEqual([]);
  expect(names(done.zones.library).sort()).toEqual(['A', 'B', 'C', 'D']);
  expect(done.seed).not.toBe(locked.seed);
  expect(done.zones.stack).toEqual([]);
});

// ── 3. Mindbreak Trap ──
test('Mindbreak Trap on your third spell exiles every spell of yours on the stack', () => {
  let s = stateWith({ hand: ['Lotus Petal', 'Gitaxian Probe', 'Pact of Negation'], library: ['A'] }, { oppHand: ['mindbreak'] });
  s = cast(s, 'Lotus Petal');
  s = cast(s, 'Gitaxian Probe', { mode: 'life' });
  expect(s.oppHand).toEqual(['mindbreak']);
  s = cast(s, 'Pact of Negation', { targetId: id(s, 'stack', 'Gitaxian Probe') });
  expect(top(s)).toEqual(expect.objectContaining({ kind: 'opponent', name: 'Mindbreak Trap' }));
  const done = resolveTop(s);
  expect(names(done.zones.exile)).toEqual(['Lotus Petal', 'Gitaxian Probe', 'Pact of Negation']);
  expect(done.zones.stack).toEqual([]);
});

test('cycling does not count toward Mindbreak Trap', () => {
  let s = stateWith({ hand: ['Street Wraith', 'Lotus Petal', 'Gitaxian Probe'], library: ['A', 'B'] }, { oppHand: ['mindbreak'] });
  s = reduce(s, { type: 'activate', id: id(s, 'hand', 'Street Wraith'), ability: 'cycle' });
  s = cast(s, 'Lotus Petal');
  s = cast(s, 'Gitaxian Probe', { mode: 'life' });
  expect(s.oppHand).toEqual(['mindbreak']);
});

// ── 4/5. Force of Will and Counterspell ──
test('Force of Will counters the Oracle', () => {
  const s = cast(withOracle({}, { oppHand: ['force'] }), ORACLE);
  expect(top(s)).toEqual(expect.objectContaining({ kind: 'opponent', name: 'Force of Will', target: id(s, 'stack', ORACLE) }));
  expect(s.log).toContain(`Opponent casts Force of Will on ${ORACLE}.`);
  const done = resolveTop(s);
  expect(done.zones.stack).toEqual([]);
  expect(names(done.zones.graveyard)).toEqual([ORACLE]);
});

test('Counterspell counters the Oracle, with a note about their lands', () => {
  const s = cast(withOracle({}, { oppHand: ['counterspell'] }), ORACLE);
  expect(s.log).toContain(`Opponent casts Counterspell on ${ORACLE}. They have two lands untapped.`);
  expect(names(resolveTop(s).zones.graveyard)).toEqual([ORACLE]);
});

test('they hold Force of Will for the Oracle', () => {
  const s = stateWith({ hand: ['Consider'], battlefield: ['Island'], library: ['A'] }, { oppHand: ['force', 'counterspell'] });
  expect(cast(s, 'Consider').zones.stack).toHaveLength(1);
});

test('your Force of Will counters their Force of Will', () => {
  const s = cast(withOracle({ hand: ['Force of Will', 'Brainstorm'] }, { oppHand: ['force'] }), ORACLE);
  const theirs = top(s);
  const mine = cast(s, 'Force of Will', { mode: 'alt', exileId: id(s, 'hand', 'Brainstorm'), targetId: theirs.id });
  const r = resolveTop(mine);
  expect(names(r.zones.stack)).toEqual([ORACLE]);
  const won = resolveTop(r);
  expect(names(won.zones.battlefield)).toContain(ORACLE);
});

// ── 6. Daze ──
test('Daze: the first spell you cannot pay one more for, else the Oracle', () => {
  const tapped = stateWith({ hand: ['Consider'], battlefield: ['Island'], library: ['A'] }, { oppHand: ['daze'] });
  expect(top(cast(tapped, 'Consider'))).toEqual(expect.objectContaining({ name: 'Daze', kind: 'opponent' }));
  const spare = stateWith({ hand: ['Consider'], battlefield: ['Island', 'Island'], library: ['A'] }, { oppHand: ['daze'] });
  expect(cast(spare, 'Consider').oppHand).toEqual(['daze']);
  const oracle = cast(withOracle({ battlefield: ['Island'] }, { oppHand: ['daze'] }), ORACLE);
  expect(top(oracle)).toEqual(expect.objectContaining({ name: 'Daze', target: id(oracle, 'stack', ORACLE) }));
});

test('Daze: paying keeps the spell; not paying counters it', () => {
  const s = cast(withOracle({ battlefield: ['Island'] }, { oppHand: ['daze'] }), ORACLE);
  const ask = resolveTop(s);
  expect(ask.pending).toEqual(expect.objectContaining({ kind: 'yesno', prompt: `Pay {1} for ${ORACLE}?`, options: ['yes', 'no'], min: 1, max: 1 }));
  const paid = reduce(ask, { type: 'choose', picks: ['yes'] });
  expect(names(paid.zones.stack)).toEqual([ORACLE]);
  expect(paid.zones.battlefield.every((c) => c.tapped)).toBe(true);
  const no = reduce(ask, { type: 'choose', picks: ['no'] });
  expect(no.zones.stack).toEqual([]);
  expect(names(no.zones.graveyard)).toEqual([ORACLE]);
  // Saying yes without the mana counters it too.
  const broke = resolveTop(cast(withOracle({}, { oppHand: ['daze'] }), ORACLE));
  const tried = reduce(broke, { type: 'choose', picks: ['yes'] });
  expect(names(tried.zones.graveyard)).toEqual([ORACLE]);
  expect(tried.log).toContain("You couldn't pay {1}.");
});

test('Cavern-cast Oracle is not countered but Mindbreak still exiles it', () => {
  const s = stateWith({ hand: [ORACLE], battlefield: ['Cavern of Souls', 'Island'] }, { oppHand: ['force', 'counterspell', 'daze'] });
  const c = cast(s, ORACLE);
  expect(c.zones.stack).toEqual([expect.objectContaining({ name: ORACLE, uncounterable: true })]);
  expect(c.oppHand).toEqual(['force', 'counterspell', 'daze']);
  const m = stateWith({ hand: [ORACLE], battlefield: ['Cavern of Souls', 'Island'] }, { oppHand: ['force', 'mindbreak'], storm: 2 });
  const mc = cast(m, ORACLE);
  expect(top(mc).name).toBe('Mindbreak Trap');
  expect(names(resolveTop(mc).zones.exile)).toEqual([ORACLE]);
});

// ── 7/8. Stifle and instant removal ──
test('Stifle counters the Oracle trigger', () => {
  const t = resolveTop(cast(withOracle({ library: ['A'] }, { oppHand: ['stifle', 'removal'] }), ORACLE));
  expect(top(t)).toEqual(expect.objectContaining({ kind: 'opponent', name: 'Stifle', target: id(t, 'stack', `${ORACLE} trigger`) }));
  expect(t.oppHand).toEqual(['removal']);
  const r = resolveTop(t);
  expect(r.zones.stack).toEqual([]);
  expect(r.outcome).toBeUndefined();
});

test('instant removal kills the Oracle in response to its trigger', () => {
  const t = resolveTop(cast(withOracle({ library: ['A', 'B'] }, { oppHand: ['removal'] }), ORACLE));
  expect(top(t)).toEqual(expect.objectContaining({ name: 'Instant removal', target: id(t, 'battlefield', ORACLE) }));
  const r = resolveTop(t);
  expect(names(r.zones.graveyard)).toEqual([ORACLE]);
  expect(resolveTop(r).outcome).toBeUndefined();
  // A perfect pile wins anyway.
  const p = resolveTop(resolveTop(resolveTop(cast(withOracle({}, { oppHand: ['removal'] }), ORACLE))));
  expect(p.outcome?.result).toBe('won');
});

// ── Review Focus ──
test('a response whose target already left fizzles', () => {
  const s = cast(withOracle({}, { oppHand: ['force'] }), ORACLE);
  const gone = reduce(s, { type: 'move', id: id(s, 'stack', ORACLE), to: 'hand' });
  const r = resolveTop(gone);
  expect(r.log).toContain('Force of Will had no target.');
  expect(names(r.zones.hand)).toEqual([ORACLE]);
});

test('undo after a forced response returns to before your cast', () => {
  const h0 = initHistory(withOracle({}, { oppHand: ['force'] }));
  const h1 = applyAction(h0, { type: 'cast', id: id(h0.present, 'hand', ORACLE) });
  expect(names(h1.present.zones.stack)).toEqual([ORACLE, 'Force of Will']);
  const h2 = undo(h1);
  expect(names(h2.present.zones.hand)).toEqual([ORACLE]);
  expect(h2.present.oppHand).toEqual(['force']);
  expect(h2.present.zones.stack).toEqual([]);
});

test('only the first rule that applies fires', () => {
  const s = cast(withOracle({}, { oppHand: ['daze', 'counterspell', 'force'], storm: 0 }), ORACLE);
  expect(names(s.zones.stack)).toEqual([ORACLE, 'Force of Will']);
  expect(s.oppHand).toEqual(['daze', 'counterspell']);
});
