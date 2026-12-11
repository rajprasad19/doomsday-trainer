import { drawCards, lockIn, nextRandom, pileRequirement } from '../actions';
import { findCard } from '../cards/index';
import type { CardDef } from '../cards/types';
import { INTERACTIONS } from '../interactions';
import type { CardInstance, GameState, InteractionId, Pending, Resolving } from '../state';
import { autoPay, devotionToBlue } from './cost';
import { opponentOnDoomsday, opponentOnTrigger } from './opponent';
import { scriptFor, type Step } from './scripts';

// Runs a resolving item's script one step at a time, pausing on choices.
// Every function here mutates the state it is given: call them on the reducer's clone.
// `extra` holds a pasted list's custom cards: they have no scripts, but count for devotion, mana and searches.

const PERMANENT_TYPES = new Set(['Creature', 'Artifact', 'Enchantment', 'Planeswalker', 'Land']);

/** Start resolving the stack item `itemId` with the script `script` (a card name or trigger key). */
export function startResolving(s: GameState, itemId: string, script: string, vars: Resolving['vars'] = {}, extra: readonly CardDef[] = []): void {
  s.resolving = { itemId, script, pc: 0, vars };
  continueResolving(s, extra);
}

/** Run steps until the script ends, a choice is needed, or the game ends. */
export function continueResolving(s: GameState, extra: readonly CardDef[] = []): void {
  const r = s.resolving;
  if (!r) return;
  const steps = scriptFor(r.script) ?? [];
  while (r.pc < steps.length && !s.pending && !s.outcome) {
    const step = steps[r.pc]!;
    const ask = question(s, step, extra);
    if (ask) {
      s.pending = ask;
      return;
    }
    run(s, step, extra);
    r.pc += 1;
  }
  if (!s.pending) finishResolving(s, extra);
}

/** Answer the pending choice, then carry on resolving. */
export function applyChoice(s: GameState, picks: string[], extra: readonly CardDef[] = []): void {
  const p = s.pending;
  const r = s.resolving;
  if (!p || !r) throw new Error('Nothing to choose.');
  const valid = new Set(p.options);
  if (picks.length < p.min || picks.length > p.max || new Set(picks).size !== picks.length || picks.some((x) => !valid.has(x))) {
    throw new Error(`Pick between ${p.min} and ${p.max} of the options.`);
  }
  const step = (scriptFor(r.script) ?? [])[r.pc];
  if (!step) throw new Error('Nothing to choose.');
  answer(s, step, picks, extra);
  s.pending = undefined;
  r.pc += 1;
  continueResolving(s, extra);
}

function finishResolving(s: GameState, extra: readonly CardDef[]): void {
  const r = s.resolving!;
  s.resolving = undefined;
  const i = s.zones.stack.findIndex((c) => c.id === r.itemId);
  if (i < 0) return;
  const [item] = s.zones.stack.splice(i, 1);
  if (!item || item.kind) return;
  const card: CardInstance = { id: item.id, name: item.name, tapped: false };
  if (item.flashback) return void s.zones.exile.push(card);
  const permanent = findCard(item.name, extra)?.types.some((t) => PERMANENT_TYPES.has(t)) ?? false;
  if (!permanent) return void s.zones.graveyard.push(card);
  enterBattlefield(s, card);
}

/** A permanent spell resolves: it enters, and its enters trigger (if scripted) goes on the stack. */
export function enterBattlefield(s: GameState, card: CardInstance): void {
  s.zones.battlefield.push({ ...card, tapped: false });
  const trigger = entersTrigger(card);
  if (!trigger) return;
  s.zones.stack.push(trigger);
  opponentOnTrigger(s, trigger.id);
}

/** The enters-the-battlefield trigger of `card`, if it has a script for one. */
export function entersTrigger(card: CardInstance): CardInstance | undefined {
  const script = `enters: ${card.name}`;
  if (!scriptFor(script)) return undefined;
  return { id: `${card.id}:enters`, name: `${card.name} trigger`, tapped: false, kind: 'trigger', source: card.id, script };
}

/** Thassa's Oracle: X and the library size, read when the trigger resolves. */
function oracleNumbers(s: GameState, extra: readonly CardDef[]): { x: number; n: number } {
  return { x: devotionToBlue(s, extra), n: s.zones.library.length };
}

const resolvingItem = (s: GameState) => s.zones.stack.find((c) => c.id === s.resolving?.itemId);
const landCount = (s: GameState, extra: readonly CardDef[]) => s.zones.battlefield.filter((c) => findCard(c.name, extra)?.types.includes('Land')).length;
const label = (i: InteractionId) => INTERACTIONS[i].label;

/** Library cards a search step may find. */
function searchable(s: GameState, step: Extract<Step, { op: 'search' }>, extra: readonly CardDef[]): string[] {
  const types = (s.resolving?.vars.types ?? []) as string[];
  const ok = (name: string) => {
    const def = findCard(name, extra);
    if (step.find === 'sorcery') return def?.types.includes('Sorcery') ?? false;
    if (step.find === 'basicLand') return /\bBasic\b/.test(def?.subtypes ?? '') && (def?.types.includes('Land') ?? false);
    return types.some((t) => new RegExp(`\\b${t}\\b`).test(def?.subtypes ?? ''));
  };
  return s.zones.library.filter((c) => ok(c.name)).map((c) => c.id);
}

function searchPrompt(s: GameState, step: Extract<Step, { op: 'search' }>): string {
  if (step.find === 'sorcery') return 'Search your library for a sorcery card to put on top, or find nothing.';
  if (step.find === 'basicLand') return 'Search your library for a basic land card (it enters tapped), or find nothing.';
  const types = (s.resolving?.vars.types ?? []) as string[];
  const a = (t: string) => `${/^[AEIOU]/.test(t) ? 'an' : 'a'} ${t}`;
  return `Search your library for ${types.map(a).join(' or ')} card, or find nothing.`;
}

/** The choice a step needs right now, or undefined if it can run straight away. */
function question(s: GameState, step: Step, extra: readonly CardDef[]): Pending | undefined {
  const top = (n: number) => s.zones.library.slice(0, n).map((c) => c.id);
  switch (step.op) {
    case 'surveil': {
      const options = top(step.n);
      if (!options.length) return undefined;
      return { kind: 'pick', prompt: surveilPrompt(s, options), options, min: 0, max: options.length };
    }
    case 'scry': {
      const options = top(step.n);
      if (!options.length) return undefined;
      return { kind: 'scry', prompt: `Scry ${step.n}: pick the cards to keep on top, in order. The rest go to the bottom.`, options, min: 0, max: options.length };
    }
    case 'ponder': {
      const options = top(step.n);
      if (!options.length) return undefined;
      return { kind: 'order', prompt: `Put the top ${options.length} back in any order (tap them top first), or shuffle.`, options: [...options, 'shuffle'], min: 1, max: options.length };
    }
    case 'dig': {
      const options = top(step.n);
      if (!options.length) return undefined;
      const n = Math.min(instantAndSorcery(s, extra) ? step.keepIfInstantAndSorcery : step.keep, options.length);
      const what = n === 1 ? 'one of them' : `${n} of them`;
      return { kind: 'pick', prompt: `Look at the top ${options.length}. Put ${what} into your hand; the rest go to the bottom.`, options, min: n, max: n };
    }
    case 'bottomRest': {
      const rest = digRest(s);
      if (rest.length < 2) return undefined;
      return { kind: 'order', prompt: `Put the other ${rest.length} on the bottom of your library in any order. The last one you pick goes to the very bottom.`, options: rest, min: rest.length, max: rest.length };
    }
    case 'putBack': {
      const n = Math.min(step.n, s.zones.hand.length);
      if (!n) return undefined;
      return { kind: 'order', prompt: `Put ${n} card${n === 1 ? '' : 's'} from your hand on top of your library. The first one you pick goes on top.`, options: s.zones.hand.map((c) => c.id), min: n, max: n };
    }
    case 'search': {
      if (step.maxLands !== undefined && landCount(s, extra) > step.maxLands) return undefined;
      const options = searchable(s, step, extra);
      if (!options.length) return undefined;
      return { kind: 'pick', prompt: searchPrompt(s, step), options, min: 0, max: 1 };
    }
    case 'predict': {
      const pool = [...s.zones.library, ...s.zones.hand, ...s.zones.graveyard].map((c) => c.name);
      const options = [...new Set(pool)].sort();
      if (!options.length) return undefined;
      return { kind: 'name', prompt: 'Name a card. If it is the card you mill, you draw two.', options, min: 1, max: 1 };
    }
    case 'doomsday': {
      const options = [...s.zones.library, ...s.zones.graveyard].map((c) => c.id);
      const need = pileRequirement(s);
      if (!need) return undefined;
      return { kind: 'pile', prompt: `Build your pile: pick ${need} cards from your library and graveyard, top card first.`, options, min: need, max: need };
    }
    case 'oracle': {
      const { x, n } = oracleNumbers(s, extra);
      if (x === 0 || x >= n) return undefined;
      return { kind: 'pick', prompt: `Thassa's Oracle: devotion ${x}, ${n} cards in your library. Pick up to one to keep on top; the rest go to the bottom.`, options: s.zones.library.slice(0, x).map((c) => c.id), min: 0, max: 1 };
    }
    case 'oppDaze': {
      const target = targetOf(s);
      if (!target) return undefined;
      return { kind: 'yesno', prompt: `Pay {1} for ${target.name}?`, options: ['yes', 'no'], min: 1, max: 1 };
    }
    case 'discardOpp': {
      const options = [...new Set(s.oppHand)];
      if (!options.length) return undefined;
      return { kind: 'pick', prompt: 'Their hand is revealed. Choose a card for them to discard.', options, min: 1, max: 1 };
    }
    default:
      return undefined;
  }
}

/** Is there an instant card and a sorcery card in your graveyard? */
function instantAndSorcery(s: GameState, extra: readonly CardDef[]): boolean {
  const types = s.zones.graveyard.filter((c) => !c.kind).map((c) => findCard(c.name, extra)?.types ?? []);
  return types.some((t) => t.includes('Instant')) && types.some((t) => t.includes('Sorcery'));
}

/** The cards a `dig` step left, still in the library. */
function digRest(s: GameState): string[] {
  const rest = (s.resolving?.vars.rest ?? []) as string[];
  return rest.filter((id) => s.zones.library.some((c) => c.id === id));
}

function surveilPrompt(s: GameState, ids: string[]): string {
  const shown = ids.map((id) => s.zones.library.find((c) => c.id === id)!.name).join(', ');
  return `Surveil: ${shown} ${ids.length === 1 ? 'is' : 'are'} on top. Pick any to put in your graveyard, or keep ${ids.length === 1 ? 'it' : 'them'}.`;
}

/** Run a step that needs no choice (or whose choice had nothing to choose from). */
function run(s: GameState, step: Step, extra: readonly CardDef[]): void {
  switch (step.op) {
    case 'draw': drawCards(s, step.n); return;
    case 'loseLife': s.life -= step.n; return;
    case 'addMana': {
      const mana = step.threshold && s.zones.graveyard.length >= 7 ? step.threshold : step.mana;
      for (const c of mana) s.mana[c] += 1;
      return;
    }
    case 'note': s.log.push(step.text); return;
    // Reached only with nothing to look at.
    case 'dig': s.resolving!.vars.rest = []; return;
    case 'bottomRest': {
      const lib = s.zones.library;
      for (const id of digRest(s)) lib.push(...lib.splice(lib.findIndex((c) => c.id === id), 1));
      return;
    }
    case 'revealOpp':
      s.log.push(`Their hand: ${s.oppHand.length ? s.oppHand.map(label).join(', ') : 'nothing'}.`);
      return;
    case 'discardOpp': s.log.push('Their hand had nothing to take.'); return;
    case 'search':
      // Nothing to find: you still searched, so you still shuffle (unless the search never happened).
      if (step.maxLands === undefined || landCount(s, extra) <= step.maxLands) shuffleLibrary(s);
      return;
    case 'predict': drawCards(s, 1); return; // nothing anywhere to name: the draw still happens
    case 'counter': counter(s, step.exile ?? false); return;
    case 'oppDaze': fizzle(s); return; // asked only while the target is there
    case 'mindbreak': {
      const mine = s.zones.stack.filter((c) => !c.kind);
      if (!mine.length) return fizzle(s);
      s.zones.stack = s.zones.stack.filter((c) => c.kind);
      s.zones.exile.push(...mine.map((c) => ({ id: c.id, name: c.name, tapped: false })));
      return;
    }
    case 'removeTarget': {
      const me = resolvingItem(s);
      const i = s.zones.battlefield.findIndex((c) => c.id === me?.target);
      if (i < 0) return fizzle(s);
      const [gone] = s.zones.battlefield.splice(i, 1);
      s.zones.graveyard.push({ ...gone!, tapped: false });
      return;
    }
    case 'surgical': {
      const me = resolvingItem(s);
      const i = s.zones.graveyard.findIndex((c) => c.id === me?.target);
      if (i < 0) return fizzle(s);
      const name = s.zones.graveyard[i]!.name;
      s.zones.exile.push(...s.zones.graveyard.splice(i, 1));
      for (const z of ['hand', 'library'] as const) {
        s.zones.exile.push(...s.zones[z].filter((c) => c.name === name));
        s.zones[z] = s.zones[z].filter((c) => c.name !== name);
      }
      shuffleLibrary(s);
      return;
    }
    case 'doomsday': doomsday(s, []); return;
    case 'oracle': {
      const { x, n } = oracleNumbers(s, extra);
      if (x >= n) s.outcome ??= { result: 'won', reason: `Thassa's Oracle: devotion ${x} ≥ ${n} cards in your library.` };
      return;
    }
    default: return; // choice steps with nothing to look at
  }
}

function doomsday(s: GameState, pile: string[]): void {
  const at = s.zones.stack.findIndex((c) => c.id === s.resolving?.itemId);
  lockIn(s, pile, at);
  opponentOnDoomsday(s);
}

/** The stack item the resolving item targets, if it is still there. */
function targetOf(s: GameState): CardInstance | undefined {
  const me = resolvingItem(s);
  return s.zones.stack.find((c) => c.id === me?.target && c.id !== me?.id);
}

function fizzle(s: GameState): void {
  const me = resolvingItem(s);
  if (me) s.log.push(`${me.name} had no target.`);
}

/** Counter the target: a card goes to the graveyard (or exile); a trigger or opponent spell just leaves. */
function counterItem(s: GameState, target: CardInstance, exile = false): void {
  s.zones.stack.splice(s.zones.stack.indexOf(target), 1);
  if (!target.kind) (exile ? s.zones.exile : s.zones.graveyard).push({ id: target.id, name: target.name, tapped: false });
}

function counter(s: GameState, exile: boolean): void {
  const me = resolvingItem(s);
  if (!me) return;
  const target = targetOf(s);
  if (!target) return fizzle(s);
  if (target.uncounterable) return void s.log.push(`${target.name} can't be countered.`);
  if (target.kind === 'opponent' && !me.kind && me.name === 'Daze') s.log.push("They don't pay for Daze.");
  counterItem(s, target, exile);
}

function answer(s: GameState, step: Step, picks: string[], extra: readonly CardDef[]): void {
  const lib = s.zones.library;
  const take = (id: string) => lib.splice(lib.findIndex((c) => c.id === id), 1)[0]!;
  switch (step.op) {
    case 'surveil':
      for (const id of picks) s.zones.graveyard.push(take(id));
      return;
    case 'scry': {
      const looked = s.pending!.options;
      const kept = picks.map(take);
      const bottom = looked.filter((id) => !picks.includes(id)).map(take);
      lib.unshift(...kept);
      lib.push(...bottom);
      return;
    }
    case 'ponder': {
      if (picks.length === 1 && picks[0] === 'shuffle') {
        shuffleLibrary(s);
        return;
      }
      const looked = s.pending!.options.filter((o) => o !== 'shuffle');
      if (picks.includes('shuffle') || picks.length !== looked.length) throw new Error(`Put all ${looked.length} cards in order, or shuffle.`);
      lib.unshift(...picks.map(take));
      return;
    }
    case 'dig': {
      s.zones.hand.push(...picks.map(take));
      s.resolving!.vars.rest = s.pending!.options.filter((id) => !picks.includes(id));
      return;
    }
    case 'bottomRest':
      lib.push(...picks.map(take));
      return;
    case 'putBack': {
      const hand = s.zones.hand;
      const cards = picks.map((id) => hand.splice(hand.findIndex((c) => c.id === id), 1)[0]!);
      lib.unshift(...cards);
      return;
    }
    case 'search': {
      const found = picks[0] ? take(picks[0]) : undefined;
      shuffleLibrary(s);
      if (!found) return;
      if (step.to === 'top') lib.unshift(found);
      else s.zones.battlefield.push({ ...found, tapped: step.to === 'battlefieldTapped' });
      return;
    }
    case 'predict': {
      const milled = lib.shift();
      if (milled) s.zones.graveyard.push(milled);
      drawCards(s, milled?.name === picks[0] ? 2 : 1);
      return;
    }
    case 'doomsday':
      doomsday(s, picks);
      return;
    case 'oracle': {
      const looked = s.pending!.options;
      const rest = looked.filter((id) => id !== picks[0]).map(take);
      for (let i = rest.length - 1; i > 0; i--) {
        const j = Math.floor(nextRandom(s) * (i + 1));
        [rest[i], rest[j]] = [rest[j]!, rest[i]!];
      }
      lib.push(...rest);
      return;
    }
    case 'oppDaze': {
      const target = targetOf(s)!;
      if (picks[0] === 'yes') {
        const pay = autoPay(s, { generic: 1, colored: [], phyrexian: [] }, { forCreature: false, phyrexianWithLife: false, extra });
        // Take only what paying changed: the runner holds on to s.resolving.
        if (pay.ok) return void Object.assign(s, { zones: pay.state.zones, mana: pay.state.mana });
        s.log.push("You couldn't pay {1}.");
      }
      counterItem(s, target);
      return;
    }
    case 'discardOpp': {
      const i = s.oppHand.indexOf(picks[0] as InteractionId);
      s.oppHand.splice(i, 1);
      s.log.push(`They discard ${label(picks[0] as InteractionId)}.`);
      return;
    }
    default:
      return;
  }
}

/** Fisher–Yates with the state's seed, so Undo and Reset replay the same shuffle. */
export function shuffleLibrary(s: GameState): void {
  const lib = s.zones.library;
  for (let i = lib.length - 1; i > 0; i--) {
    const j = Math.floor(nextRandom(s) * (i + 1));
    [lib[i], lib[j]] = [lib[j]!, lib[i]!];
  }
}
