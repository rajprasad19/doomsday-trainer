import { expect, test } from 'vitest';
import { reduce } from '../src/actions';
import { coach, mainMoves } from '../src/engine/coach';
import type { GameState } from '../src/state';
import { stateWith } from './helpers';

const ORACLE = "Thassa's Oracle";
const id = (s: GameState, zone: keyof GameState['zones'], name: string) => s.zones[zone].find((c) => c.name === name)!.id;
const labels = (s: GameState, zone: keyof GameState['zones'], name: string) => mainMoves(s, id(s, zone, name)).map((m) => m.label);

// ── coach(): one test per banner case, in order ──
test('1. a pending choice shows its prompt', () => {
  const s = stateWith({ hand: ['Consider'], battlefield: ['Island'], library: ['Street Wraith', 'A'] }, { pileLocked: true });
  const r = reduce(reduce(s, { type: 'cast', id: id(s, 'hand', 'Consider') }), { type: 'resolveTop' });
  expect(coach(r)).toEqual({ text: r.pending!.prompt });
});

test('2. an outcome: You won / You lost, with Check', () => {
  expect(coach(stateWith({}, { outcome: { result: 'won', reason: 'x' } }))).toEqual({ text: 'You won.', button: { label: 'Check', kind: 'check' } });
  expect(coach(stateWith({}, { outcome: { result: 'lost', reason: 'You drew from an empty library.' } })).text).toBe('You lost: You drew from an empty library.');
});

test('3. an opponent spell on top: the log line plus Respond, or Resolve', () => {
  const s = stateWith({ hand: [ORACLE], battlefield: ['Island', 'Island'] }, { oppHand: ['force'], pileLocked: true });
  const r = reduce(s, { type: 'cast', id: id(s, 'hand', ORACLE) });
  expect(coach(r)).toEqual({ text: `Opponent casts Force of Will on ${ORACLE}. Respond, or Resolve.`, button: { label: 'Resolve', kind: 'resolve' } });
});

test('4. Doomsday on the stack, pile not locked', () => {
  expect(coach(stateWith({ stack: ['Doomsday'] }))).toEqual({
    text: "Goal: win with Thassa's Oracle. Resolve Doomsday and build your pile.",
    button: { label: 'Resolve Doomsday', kind: 'buildPile' },
  });
});

test('5. anything else on the stack: Resolve it', () => {
  expect(coach(stateWith({ stack: ['Consider'] }, { pileLocked: true }))).toEqual({ text: 'Resolve Consider.', button: { label: 'Resolve', kind: 'resolve' } });
});

test("6. pile locked at the opponent's end step: start your turn", () => {
  expect(coach(stateWith({ library: ['A'] }, { pileLocked: true, step: 'oppEnd' }))).toEqual({
    text: 'Start your turn: untap, then draw.', button: { label: 'Start my turn', kind: 'startTurn' },
  });
});

test('7. Oracle castable and the library small enough: cast it to win', () => {
  const s = stateWith({ hand: [ORACLE], battlefield: ['Island', 'Island'], library: ['A', 'B'] }, { pileLocked: true });
  expect(coach(s).text).toBe("Cast Thassa's Oracle to win.");
  const unpaid = stateWith({ hand: [ORACLE], battlefield: ['Island'], library: ['A', 'B'] }, { pileLocked: true });
  expect(coach(unpaid).text).not.toBe("Cast Thassa's Oracle to win.");
  const deep = stateWith({ hand: [ORACLE], battlefield: ['Island', 'Island'], library: ['A', 'B', 'C'] }, { pileLocked: true });
  expect(coach(deep).text).not.toBe("Cast Thassa's Oracle to win.");
});

test('8. otherwise: library and the devotion the Oracle will see', () => {
  expect(coach(stateWith({ library: ['A', 'B', 'C', 'D'] }, { pileLocked: true })).text).toBe('Library 4 · devotion 2. Get 4 down to 2 or less.');
  expect(coach(stateWith({ library: ['A', 'B', 'C', 'D', 'E'], battlefield: [ORACLE] }, { pileLocked: true })).text).toBe('Library 5 · devotion 4. Get 5 down to 4 or less.');
});

// ── mainMoves(): one test per move type ──
test('a land in hand: Play land', () => {
  const s = stateWith({ hand: ['Island'] });
  expect(mainMoves(s, id(s, 'hand', 'Island'))).toEqual([{ label: 'Play land', action: { type: 'playLand', id: id(s, 'hand', 'Island') }, primary: true }]);
});

test('an untapped land taps for each of its colours; a tapped one has no move', () => {
  const s = stateWith({ battlefield: ['Island', 'Underground Sea'] });
  expect(labels(s, 'battlefield', 'Island')).toEqual(['Tap for U']);
  const sea = mainMoves(s, id(s, 'battlefield', 'Underground Sea'));
  expect(sea.map((m) => m.label)).toEqual(['Tap for U', 'Tap for B']);
  expect(sea[1]!.action).toEqual({ type: 'activate', id: id(s, 'battlefield', 'Underground Sea'), ability: 'mana', color: 'B' });
  const t = reduce(s, { type: 'tap', id: id(s, 'battlefield', 'Island'), tapped: true });
  expect(labels(t, 'battlefield', 'Island')).toEqual([]);
});

test('a payable cantrip: Cast ({U})', () => {
  const s = stateWith({ hand: ['Consider'], battlefield: ['Island'] });
  const [m] = mainMoves(s, id(s, 'hand', 'Consider'));
  expect(m).toEqual({ label: 'Cast ({U})', action: { type: 'cast', id: id(s, 'hand', 'Consider') }, primary: true });
});

test('Force of Will offers its free cost; it needs a card to exile', () => {
  const s = stateWith({ hand: ['Force of Will', 'Brainstorm'], stack: ['Ponder'] });
  const moves = mainMoves(s, id(s, 'hand', 'Force of Will'));
  expect(moves.map((m) => m.label)).toEqual(['Cast free (exile a blue card, 1 life)', 'Cast anyway']);
  expect(moves[0]).toEqual(expect.objectContaining({ needs: 'exile', primary: true }));
  expect(moves[0]!.action).toEqual(expect.objectContaining({ mode: 'alt', targetId: id(s, 'stack', 'Ponder') }));
  expect(moves[1]!.warn).toMatch('Not enough mana');
});

test('Daze offers "Cast free (return an Island)"; Probe offers "Cast for 2 life"', () => {
  const s = stateWith({ hand: ['Daze', 'Gitaxian Probe'], battlefield: ['Island'] });
  expect(labels(s, 'hand', 'Daze')).toContain('Cast free (return an Island)');
  expect(mainMoves(s, id(s, 'hand', 'Daze')).find((m) => m.label.startsWith('Cast free'))!.needs).toBe('land');
  expect(labels(s, 'hand', 'Gitaxian Probe')).toEqual(['Cast ({U/P})', 'Cast for 2 life']);
});

test('Street Wraith: cycling first, casting it is a wasted 5 mana', () => {
  const s = stateWith({ hand: ['Street Wraith', 'Edge of Autumn'] });
  expect(labels(s, 'hand', 'Street Wraith')).toEqual(['Cycle (2 life)', 'Cast anyway']);
  const edge = mainMoves(s, id(s, 'hand', 'Edge of Autumn'));
  expect(edge[0]).toEqual(expect.objectContaining({ label: 'Cycle (sacrifice a land)', needs: 'land' }));
});

test('Lotus Petal and LED on the battlefield: mana moves that need a colour', () => {
  const s = stateWith({ battlefield: ['Lotus Petal', "Lion's Eye Diamond", 'Polluted Delta'] });
  expect(mainMoves(s, id(s, 'battlefield', 'Lotus Petal'))).toEqual([expect.objectContaining({ label: 'Sacrifice for mana', needs: 'color', action: expect.objectContaining({ ability: 'sacMana' }) })]);
  expect(labels(s, 'battlefield', "Lion's Eye Diamond")).toEqual(['Crack for 3 mana']);
  expect(labels(s, 'battlefield', 'Polluted Delta')).toEqual(['Crack (1 life)']);
});

test('an unpayable Oracle: Cast anyway, with a warning and force', () => {
  const s = stateWith({ hand: [ORACLE], battlefield: ['Island'] });
  const [m] = mainMoves(s, id(s, 'hand', ORACLE));
  expect(m!.label).toBe('Cast anyway');
  expect(m!.warn).toBe('Not enough mana: you need 1 more.');
  expect(m!.action).toEqual(expect.objectContaining({ type: 'cast', force: true }));
});

test('Deep Analysis in the graveyard: Flashback', () => {
  const s = stateWith({ graveyard: ['Deep Analysis'], battlefield: ['Island', 'Island'] });
  expect(labels(s, 'graveyard', 'Deep Analysis')).toEqual(['Flashback ({1}{U}, 3 life)']);
});

test('no moves while a choice waits, or for a card with nothing to do', () => {
  const s = stateWith({ library: ['A'], hand: ['Island'] }, { pending: { kind: 'pick', prompt: 'p', options: [], min: 0, max: 0 } });
  expect(mainMoves(s, id(s, 'hand', 'Island'))).toEqual([]);
  const t = stateWith({ library: ['A'] });
  expect(mainMoves(t, id(t, 'library', 'A'))).toEqual([]);
});
