import { expect, test } from 'vitest';
import { reduce } from '../src/actions';
import { castCheck } from '../src/engine/play';
import type { CardDef } from '../src/cards/types';
import { names, stateWith } from './helpers';

const id = (s: ReturnType<typeof stateWith>, zone: keyof typeof s.zones, name: string) =>
  s.zones[zone].find((c) => c.name === name)!.id;

test('cast pays, stacks and counts storm', () => {
  const s = stateWith({ hand: ['Consider'], battlefield: ['Island'] });
  const n = reduce(s, { type: 'cast', id: id(s, 'hand', 'Consider') });
  expect(n.zones.battlefield[0]!.tapped).toBe(true);
  expect(names(n.zones.stack)).toEqual(['Consider']);
  expect(n.zones.hand).toEqual([]);
  expect(n.storm).toBe(1);
});

test('cast refuses an unpayable cost; force casts anyway', () => {
  const s = stateWith({ hand: ['Consider'], battlefield: ['Swamp'] });
  const cid = id(s, 'hand', 'Consider');
  expect(() => reduce(s, { type: 'cast', id: cid })).toThrow('Not enough mana');
  expect(castCheck(s, cid).ok).toBe(false);
  const n = reduce(s, { type: 'cast', id: cid, force: true });
  expect(names(n.zones.stack)).toEqual(['Consider']);
  expect(n.zones.battlefield[0]!.tapped).toBe(false);
});

test('sorcery at their end step warns via castCheck', () => {
  const s = stateWith({ hand: ['Ponder', 'Consider'], battlefield: ['Island', 'Island'] }, { step: 'oppEnd' });
  expect(castCheck(s, id(s, 'hand', 'Ponder')).problems).toContain("Sorceries can't be cast at the opponent's end step.");
  expect(castCheck(s, id(s, 'hand', 'Consider'))).toEqual({ ok: true, problems: [] });
  expect(() => reduce(s, { type: 'cast', id: id(s, 'hand', 'Ponder') })).toThrow("Sorceries can't");
});

test('Force of Will alternative cost exiles a blue card and costs 1 life', () => {
  const s = stateWith({ hand: ['Force of Will', 'Brainstorm', 'Dark Ritual'], stack: ['Doomsday'] });
  const fow = id(s, 'hand', 'Force of Will');
  expect(() => reduce(s, { type: 'cast', id: fow, mode: 'alt', exileId: id(s, 'hand', 'Dark Ritual') })).toThrow('blue card');
  const n = reduce(s, { type: 'cast', id: fow, mode: 'alt', exileId: id(s, 'hand', 'Brainstorm'), targetId: id(s, 'stack', 'Doomsday') });
  expect(n.life).toBe(19);
  expect(names(n.zones.exile)).toEqual(['Brainstorm']);
  expect(names(n.zones.stack)).toEqual(['Doomsday', 'Force of Will']);
  expect(n.zones.stack[1]!.target).toBe(s.zones.stack[0]!.id);
});

test('Daze alternative cost returns an Island to hand', () => {
  const s = stateWith({ hand: ['Daze'], battlefield: ['Underground Sea', 'Swamp'] });
  const daze = id(s, 'hand', 'Daze');
  expect(() => reduce(s, { type: 'cast', id: daze, mode: 'alt', returnId: id(s, 'battlefield', 'Swamp') })).toThrow('Island');
  const n = reduce(s, { type: 'cast', id: daze, mode: 'alt', returnId: id(s, 'battlefield', 'Underground Sea') });
  expect(names(n.zones.hand)).toEqual(['Underground Sea']);
  expect(names(n.zones.battlefield)).toEqual(['Swamp']);
  expect(names(n.zones.stack)).toEqual(['Daze']);
});

test('Gitaxian Probe for 2 life', () => {
  const s = stateWith({ hand: ['Gitaxian Probe'], library: ['A'] });
  const n = reduce(s, { type: 'cast', id: id(s, 'hand', 'Gitaxian Probe'), mode: 'life' });
  expect(n.life).toBe(18);
  expect(names(n.zones.stack)).toEqual(['Gitaxian Probe']);
});

test('Street Wraith cycling: 2 life, goes to graveyard, draws on resolve, storm unchanged', () => {
  const s = stateWith({ hand: ['Street Wraith'], library: ['A', 'B'] });
  const n = reduce(s, { type: 'activate', id: id(s, 'hand', 'Street Wraith'), ability: 'cycle' });
  expect(n.life).toBe(18);
  expect(names(n.zones.graveyard)).toEqual(['Street Wraith']);
  expect(n.zones.stack).toEqual([expect.objectContaining({ name: 'Street Wraith: cycling', kind: 'trigger' })]);
  expect(n.storm).toBe(0);
  const r = reduce(n, { type: 'resolveTop' });
  expect(names(r.zones.hand)).toEqual(['A']);
  expect(r.zones.stack).toEqual([]);
  expect(names(r.zones.graveyard)).toEqual(['Street Wraith']);
});

test('Edge of Autumn cycling sacrifices the chosen land', () => {
  const s = stateWith({ hand: ['Edge of Autumn'], battlefield: ['Island', 'Lotus Petal'], library: ['A'] });
  const edge = id(s, 'hand', 'Edge of Autumn');
  expect(() => reduce(s, { type: 'activate', id: edge, ability: 'cycle' })).toThrow('Choose a land to sacrifice.');
  expect(() => reduce(s, { type: 'activate', id: edge, ability: 'cycle', sacId: id(s, 'battlefield', 'Lotus Petal') })).toThrow('Choose a land to sacrifice.');
  const n = reduce(s, { type: 'activate', id: edge, ability: 'cycle', sacId: id(s, 'battlefield', 'Island') });
  expect(names(n.zones.graveyard)).toEqual(['Island', 'Edge of Autumn']);
  expect(names(n.zones.battlefield)).toEqual(['Lotus Petal']);
  expect(names(reduce(n, { type: 'resolveTop' }).zones.hand)).toEqual(['A']);
});

test('Lotus Petal and LED make mana; LED discards the hand', () => {
  const s = stateWith({ hand: ['Brainstorm', 'Ponder'], battlefield: ['Lotus Petal', "Lion's Eye Diamond"] });
  const p = reduce(s, { type: 'activate', id: id(s, 'battlefield', 'Lotus Petal'), ability: 'sacMana', color: 'U' });
  expect(p.mana.U).toBe(1);
  expect(names(p.zones.graveyard)).toEqual(['Lotus Petal']);
  const l = reduce(p, { type: 'activate', id: id(s, 'battlefield', "Lion's Eye Diamond"), ability: 'crack', color: 'B' });
  expect(l.mana.B).toBe(3);
  expect(l.zones.hand).toEqual([]);
  expect(names(l.zones.graveyard)).toEqual(['Lotus Petal', 'Brainstorm', 'Ponder', "Lion's Eye Diamond"]);
  expect(l.zones.battlefield).toEqual([]);
});

test('fetchland: 1 life, pick a matching land, shuffles', () => {
  const s = stateWith({ battlefield: ['Polluted Delta'], library: ['Brainstorm', 'Underground Sea', 'Forest', 'Island', 'Ponder'] });
  const n = reduce(s, { type: 'activate', id: id(s, 'battlefield', 'Polluted Delta'), ability: 'fetch' });
  expect(n.life).toBe(19);
  expect(names(n.zones.graveyard)).toEqual(['Polluted Delta']);
  expect(n.pending?.kind).toBe('pick');
  expect(n.pending?.options).toEqual([id(s, 'library', 'Underground Sea'), id(s, 'library', 'Island')]);
  expect(n.pending?.max).toBe(1);
  const r = reduce(n, { type: 'choose', picks: [id(s, 'library', 'Underground Sea')] });
  expect(r.zones.battlefield).toEqual([expect.objectContaining({ name: 'Underground Sea', tapped: false })]);
  expect(names(r.zones.library).sort()).toEqual(['Brainstorm', 'Forest', 'Island', 'Ponder']);
  expect(r.zones.stack).toEqual([]);
  expect(r.seed).not.toBe(s.seed);
});

test('a card with no script and no text resolves by hand', () => {
  const mystery: CardDef = { name: 'Mystery Card', cost: '', mv: 0, types: [], text: '', tags: [] };
  const s = stateWith({ hand: ['Mystery Card'] });
  const n = reduce(s, { type: 'cast', id: id(s, 'hand', 'Mystery Card') }, [mystery]);
  const r = reduce(n, { type: 'resolveTop' }, [mystery]);
  expect(names(r.zones.graveyard)).toEqual(['Mystery Card']);
  expect(r.log).toContain('Mystery Card resolved: do its effect by hand.');
  // Unknown to the card list entirely: same outcome.
  const u = stateWith({ hand: ['Nobody Knows'] });
  const ur = reduce(reduce(u, { type: 'cast', id: id(u, 'hand', 'Nobody Knows') }), { type: 'resolveTop' });
  expect(names(ur.zones.graveyard)).toEqual(['Nobody Knows']);
});

test('a permanent spell resolves onto the battlefield', () => {
  const s = stateWith({ hand: ['Lotus Petal'] });
  const r = reduce(reduce(s, { type: 'cast', id: id(s, 'hand', 'Lotus Petal') }), { type: 'resolveTop' });
  expect(names(r.zones.battlefield)).toEqual(['Lotus Petal']);
  expect(r.log).toEqual([]);
  expect(r.storm).toBe(1);
});

test('resolveTop with an empty stack throws', () => {
  expect(() => reduce(stateWith({}), { type: 'resolveTop' })).toThrow('The stack is empty.');
});

test('a scripted spell resolves through its script', () => {
  const s = stateWith({ hand: ['Dark Ritual'], battlefield: ['Swamp'] });
  const r = reduce(reduce(s, { type: 'cast', id: id(s, 'hand', 'Dark Ritual') }), { type: 'resolveTop' });
  expect(r.mana.B).toBe(3);
  expect(names(r.zones.graveyard)).toEqual(['Dark Ritual']);
});

test('lands cannot be cast', () => {
  const s = stateWith({ hand: ['Island'] });
  expect(castCheck(s, id(s, 'hand', 'Island')).problems).toContain('Lands are played, not cast.');
});

test("Force of Negation's free cost works only on the opponent's turn", () => {
  const s = stateWith({ hand: ['Force of Negation', 'Brainstorm'] });
  const fon = id(s, 'hand', 'Force of Negation');
  expect(castCheck(s, fon, 'alt').problems).toContain("Force of Negation's free cost works only on the opponent's turn.");
  expect(castCheck({ ...s, step: 'oppEnd' }, fon, 'alt').ok).toBe(true);
});
