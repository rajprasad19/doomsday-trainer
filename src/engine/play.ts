import { findCard } from '../cards/index';
import type { CardDef, ManaColor } from '../cards/types';
import { markOverride, type CardInstance, type GameState } from '../state';
import { autoPay, landColors, parseCost } from './cost';
import { opponentOnCast } from './opponent';
import { enterBattlefield, entersTrigger, startResolving } from './run';
import { scriptFor } from './scripts';

// Casting spells, activating abilities and resolving the stack.
// Every function here mutates the state it is given: call them on the reducer's clone.

export type CastMode = 'alt' | 'life' | 'flashback';
/** A Lotus Petal to sacrifice for `color` as part of a cast. */
export interface PetalUse { id: string; color: ManaColor }
export interface CastOpts { mode?: CastMode; exileId?: string; returnId?: string; targetId?: string; force?: boolean; petals?: PetalUse[] }
export type Ability = 'mana' | 'sacMana' | 'crack' | 'cycle' | 'fetch';
export interface ActivateOpts { ability: Ability; color?: ManaColor; sacId?: string }

const PERMANENT_TYPES = new Set(['Creature', 'Artifact', 'Enchantment', 'Planeswalker', 'Land']);
const PETAL = 'Lotus Petal';
const SORCERY_TIMING = "Sorceries can't be cast at the opponent's end step.";

export const isPermanent = (def: CardDef | undefined) => def?.types.some((t) => PERMANENT_TYPES.has(t)) ?? false;
export const isLand = (def: CardDef | undefined) => def?.types.includes('Land') ?? false;
export const hasSubtype = (def: CardDef | undefined, sub: string) => new RegExp(`\\b${sub}\\b`).test(def?.subtypes ?? '');
/** A blue card: {U} in its mana cost, Phyrexian and hybrid included. */
export const isBlue = (def: CardDef | undefined) => /\{[^}]*U[^}]*\}/.test(def?.cost ?? '');

/** Alternative costs the engine knows, by card name. */
const ALT: Record<string, 'exileBlue' | 'returnIsland'> = {
  'Force of Will': 'exileBlue',
  'Force of Negation': 'exileBlue',
  Daze: 'returnIsland',
};

function zoneFor(mode: CastMode | undefined): 'hand' | 'graveyard' {
  return mode === 'flashback' ? 'graveyard' : 'hand';
}

/** Why casting `id` this way would not work, without changing anything. */
export function castCheck(s: GameState, id: string, mode?: string, extra: readonly CardDef[] = []): { ok: boolean; problems: string[] } {
  const m = mode as CastMode | undefined;
  const from = zoneFor(m);
  const card = s.zones[from].find((c) => c.id === id);
  if (!card) return { ok: false, problems: [from === 'hand' ? 'That card is not in your hand.' : 'That card is not in your graveyard.'] };
  const def = findCard(card.name, extra);
  const problems: string[] = [];
  if (isLand(def)) problems.push('Lands are played, not cast.');
  if (s.step === 'oppEnd' && def?.types.includes('Sorcery')) problems.push(SORCERY_TIMING);
  if (m === 'alt') {
    if (!ALT[def?.name ?? '']) problems.push(`${card.name} has no alternative cost.`);
    if (def?.name === 'Force of Negation' && s.step !== 'oppEnd') problems.push("Force of Negation's free cost works only on the opponent's turn.");
  } else if (!isLand(def)) {
    const pay = autoPay(s, costFor(def, m), { forCreature: def?.types.includes('Creature') ?? false, phyrexianWithLife: m === 'life', extra });
    if (!pay.ok) problems.push(pay.problem!);
  }
  return { ok: problems.length === 0, problems };
}

function costFor(def: CardDef | undefined, mode: CastMode | undefined) {
  if (mode === 'flashback') {
    const fb = /Flashback—((?:\{[^}]+\})+)/.exec(def?.text ?? '');
    return parseCost(fb?.[1] ?? '');
  }
  return parseCost(def?.cost ?? '');
}

/** Cast a spell from your hand (or graveyard, for flashback). */
export function cast(s: GameState, id: string, o: CastOpts, extra: readonly CardDef[] = []): void {
  for (const p of o.petals ?? []) sacrificePetal(s, p, extra);
  const check = castCheck(s, id, o.mode, extra);
  const from = zoneFor(o.mode);
  const idx = s.zones[from].findIndex((c) => c.id === id);
  if (idx < 0) throw new Error(check.problems[0]);
  const card = s.zones[from][idx]!;
  const def = findCard(card.name, extra);
  if (!o.force && !check.ok) throw new Error(check.problems[0]);
  if (o.force && !check.ok) {
    const verb = o.mode === 'flashback' ? 'Flashed back' : 'Cast';
    markOverride(s, `${verb} ${card.name} without paying for it: ${check.problems[0]}`);
  }

  let uncounterable = false;
  if (o.mode === 'alt') payAlternative(s, card, def, o, extra);
  else if (!o.force) {
    const pay = autoPay(s, costFor(def, o.mode), { forCreature: def?.types.includes('Creature') ?? false, phyrexianWithLife: o.mode === 'life', extra });
    if (!pay.ok) throw new Error(pay.problem);
    Object.assign(s, pay.state);
    uncounterable = pay.usedCavern;
  }
  if (o.mode === 'flashback') payFlashbackExtras(s, def);

  const zone = s.zones[from];
  zone.splice(zone.findIndex((c) => c.id === id), 1);
  const item: CardInstance = { id, name: card.name, tapped: false };
  if (o.targetId) item.target = o.targetId;
  if (uncounterable) item.uncounterable = true;
  if (o.mode === 'flashback') item.flashback = true;
  s.zones.stack.push(item);
  s.storm += 1;
  opponentOnCast(s, id, extra);
}

function payAlternative(s: GameState, card: CardInstance, def: CardDef | undefined, o: CastOpts, extra: readonly CardDef[]): void {
  const kind = ALT[def?.name ?? ''];
  if (kind === 'exileBlue') {
    const ex = s.zones.hand.find((c) => c.id === o.exileId && c.id !== card.id);
    if (!ex || !isBlue(findCard(ex.name, extra))) throw new Error('Choose another blue card in your hand to exile.');
    s.zones.hand.splice(s.zones.hand.indexOf(ex), 1);
    s.zones.exile.push(ex);
    if (def?.name === 'Force of Will') s.life -= 1;
  } else if (kind === 'returnIsland') {
    const land = s.zones.battlefield.find((c) => c.id === o.returnId);
    if (!land || !hasSubtype(findCard(land.name, extra), 'Island')) throw new Error('Choose an Island you control to return to your hand.');
    s.zones.battlefield.splice(s.zones.battlefield.indexOf(land), 1);
    s.zones.hand.push({ ...land, tapped: false });
  }
}

/** Flashback costs beyond mana, e.g. Deep Analysis's "Pay 3 life". */
function payFlashbackExtras(s: GameState, def: CardDef | undefined): void {
  const life = /Flashback—(?:\{[^}]+\})*,? ?Pay (\d+) life/.exec(def?.text ?? '');
  if (life) s.life -= Number(life[1]);
}

/** Activate an ability of a permanent (or, for cycling, a card in hand). */
export function activate(s: GameState, id: string, o: ActivateOpts, extra: readonly CardDef[] = []): void {
  if (o.ability === 'cycle') return cycle(s, id, o.sacId, extra);
  const p = s.zones.battlefield.find((c) => c.id === id);
  if (!p) throw new Error(`No permanent with id ${id}`);
  const sacrifice = () => {
    s.zones.battlefield.splice(s.zones.battlefield.indexOf(p), 1);
    s.zones.graveyard.push({ ...p, tapped: false });
  };
  const color = o.color ?? 'C';
  switch (o.ability) {
    case 'mana':
      if (p.tapped) throw new Error(`${p.name} is already tapped.`);
      if (!landColors(p.name, extra).includes(color)) throw new Error(`${p.name} can't make that colour.`);
      p.tapped = true;
      s.mana[color] += 1;
      return;
    case 'sacMana':
      if (p.tapped) throw new Error(`${p.name} is already tapped.`);
      if (!landColors(p.name, extra).includes(color)) throw new Error(`${p.name} can't make that colour.`);
      sacrifice();
      s.mana[color] += 1;
      return;
    case 'crack':
      if (!(findCard(p.name, extra)?.text ?? '').includes('Discard your hand, Sacrifice')) throw new Error(`${p.name} can't do that.`);
      s.zones.graveyard.push(...s.zones.hand.splice(0));
      sacrifice();
      s.mana[color] += 3;
      return;
    case 'fetch': {
      const m = /Search your library for an? (\w+) or (\w+) card, put it onto the battlefield/.exec(findCard(p.name, extra)?.text ?? '');
      if (!m) throw new Error(`${p.name} can't search for a land.`);
      if (p.tapped) throw new Error(`${p.name} is already tapped.`);
      s.life -= 1;
      sacrifice();
      const itemId = `${id}:fetch`;
      s.zones.stack.push({ id: itemId, name: `${p.name}: search`, tapped: false, kind: 'trigger', source: id, script: 'trigger: fetch' });
      startResolving(s, itemId, 'trigger: fetch', { types: [m[1]!, m[2]!] }, extra);
      return;
    }
  }
}

function cycle(s: GameState, id: string, sacId: string | undefined, extra: readonly CardDef[]): void {
  const card = s.zones.hand.find((c) => c.id === id);
  if (!card) throw new Error('That card is not in your hand.');
  const text = findCard(card.name, extra)?.text ?? '';
  const life = /Cycling—Pay (\d+) life/.exec(text);
  const sacLand = /Cycling—Sacrifice a land/.test(text);
  const mana = /Cycling ((?:\{[^}]+\})+)/.exec(text);
  if (!life && !sacLand && !mana) throw new Error(`${card.name} has no cycling.`);
  if (sacLand) {
    const land = s.zones.battlefield.find((c) => c.id === sacId && isLand(findCard(c.name, extra)));
    if (!land) throw new Error('Choose a land to sacrifice.');
    s.zones.battlefield.splice(s.zones.battlefield.indexOf(land), 1);
    s.zones.graveyard.push({ ...land, tapped: false });
  }
  if (mana) {
    const pay = autoPay(s, parseCost(mana[1]!), { forCreature: false, phyrexianWithLife: false, extra });
    if (!pay.ok) throw new Error(pay.problem);
    Object.assign(s, pay.state);
  }
  if (life) s.life -= Number(life[1]);
  s.zones.hand.splice(s.zones.hand.indexOf(card), 1);
  s.zones.graveyard.push(card);
  s.zones.stack.push({ id: `${id}:cycle`, name: `${card.name}: cycling`, tapped: false, kind: 'trigger', source: id, script: 'trigger: cycling' });
}

/** The script key for a stack item: triggers carry theirs, cards use their name. */
export function scriptKey(item: CardInstance): string {
  return item.script ?? item.name;
}

/** Play a land from your hand: it enters (tapped, if its text says so) and its enters trigger resolves at once. */
export function playLand(s: GameState, id: string, extra: readonly CardDef[] = []): void {
  const card = s.zones.hand.find((c) => c.id === id);
  if (!card) throw new Error('That card is not in your hand.');
  const def = findCard(card.name, extra);
  if (!isLand(def)) throw new Error('Only lands can be played.');
  s.zones.hand.splice(s.zones.hand.indexOf(card), 1);
  s.zones.battlefield.push({ ...card, tapped: /This land enters tapped/.test(def?.text ?? '') });
  const trigger = entersTrigger(card);
  if (!trigger) return;
  s.zones.stack.push(trigger);
  startResolving(s, trigger.id, trigger.script!, {}, extra);
}

/** Resolve the top item of the stack. */
export function resolveTop(s: GameState, extra: readonly CardDef[] = []): void {
  const top = s.zones.stack[s.zones.stack.length - 1];
  if (!top) throw new Error('The stack is empty.');
  const key = scriptKey(top);
  if (scriptFor(key)) return startResolving(s, top.id, key, {}, extra);
  s.zones.stack.pop();
  if (top.kind) return;
  const def = findCard(top.name, extra);
  if (isPermanent(def)) {
    enterBattlefield(s, { id: top.id, name: top.name, tapped: false });
    if (!entersTrigger(top) && /When this \w+ enters/.test(def?.text ?? '')) s.log.push(`${top.name} entered: do its trigger by hand.`);
  } else {
    s.zones.graveyard.push({ id: top.id, name: top.name, tapped: false });
    s.log.push(`${top.name} resolved: do its effect by hand.`);
  }
}

function sacrificePetal(s: GameState, p: PetalUse, extra: readonly CardDef[]): void {
  const petal = s.zones.battlefield.find((c) => c.id === p.id);
  if (!petal || petal.name !== PETAL || petal.tapped) throw new Error('Only an untapped Lotus Petal can be sacrificed this way.');
  activate(s, p.id, { ability: 'sacMana', color: p.color }, extra);
}

/** Every way to pick `k` colours from `colors`, earlier colours first (repeats allowed). */
function colorChoices(colors: ManaColor[], k: number, from = 0): ManaColor[][] {
  if (k === 0) return [[]];
  return colors.slice(from).flatMap((c, i) => colorChoices(colors, k - 1, from + i).map((rest) => [c, ...rest]));
}

/**
 * The fewest untapped Lotus Petals that make a normal cast of `id` (from hand) legal, after
 * lands and the pool: [] when none is needed, undefined when no number of Petals helps.
 * Each Petal makes a colour the cost lacks, else blue. Lion's Eye Diamond is never used.
 */
export function petalPlan(s: GameState, id: string, extra: readonly CardDef[] = []): PetalUse[] | undefined {
  if (castCheck(s, id, undefined, extra).ok) return [];
  const card = s.zones.hand.find((c) => c.id === id);
  if (!card) return undefined;
  const cost = parseCost(findCard(card.name, extra)?.cost ?? '');
  const colors = [...new Set<ManaColor>([...cost.colored.filter((c) => c !== 'C'), 'U'])];
  const petals = s.zones.battlefield.filter((c) => c.name === PETAL && !c.tapped);
  for (let k = 1; k <= petals.length; k++) {
    for (const choice of colorChoices(colors, k)) {
      const plan = petals.slice(0, k).map((p, i) => ({ id: p.id, color: choice[i]! }));
      const t = structuredClone(s);
      for (const p of plan) sacrificePetal(t, p, extra);
      if (castCheck(t, id, undefined, extra).ok) return plan;
    }
  }
  return undefined;
}
