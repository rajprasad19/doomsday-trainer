import { drawCards, nextRandom } from '../actions';
import { findCard } from '../cards/index';
import { findCard as findDef } from '../cards/index';
import type { GameState, Pending, Resolving } from '../state';
import { scriptFor, type Step } from './scripts';

// Runs a resolving item's script one step at a time, pausing on choices.
// Every function here mutates the state it is given: call them on the reducer's clone.

const PERMANENT_TYPES = new Set(['Creature', 'Artifact', 'Enchantment', 'Planeswalker', 'Land']);

/** Start resolving the stack item `itemId` with the script of card `script`. */
export function startResolving(s: GameState, itemId: string, script: string, vars: Resolving['vars'] = {}): void {
  s.resolving = { itemId, script, pc: 0, vars };
  continueResolving(s);
}

/** Run steps until the script ends, a choice is needed, or the game ends. */
export function continueResolving(s: GameState): void {
  const r = s.resolving;
  if (!r) return;
  const steps = scriptFor(r.script) ?? [];
  while (r.pc < steps.length && !s.pending && !s.outcome) {
    const step = steps[r.pc]!;
    const ask = question(s, step);
    if (ask) {
      s.pending = ask;
      return;
    }
    run(s, step);
    r.pc += 1;
  }
  if (!s.pending) finishResolving(s);
}

/** Answer the pending choice, then carry on resolving. */
export function applyChoice(s: GameState, picks: string[]): void {
  const p = s.pending;
  const r = s.resolving;
  if (!p || !r) throw new Error('Nothing to choose.');
  const valid = new Set(p.options);
  if (picks.length < p.min || picks.length > p.max || new Set(picks).size !== picks.length || picks.some((x) => !valid.has(x))) {
    throw new Error(`Pick between ${p.min} and ${p.max} of the options.`);
  }
  const step = (scriptFor(r.script) ?? [])[r.pc];
  if (!step) throw new Error('Nothing to choose.');
  answer(s, step, picks);
  s.pending = undefined;
  r.pc += 1;
  continueResolving(s);
}

function finishResolving(s: GameState): void {
  const r = s.resolving!;
  s.resolving = undefined;
  const i = s.zones.stack.findIndex((c) => c.id === r.itemId);
  if (i < 0) return;
  const [item] = s.zones.stack.splice(i, 1);
  if (!item || item.kind) return;
  const def = findCard(item.name);
  const permanent = def?.types.some((t) => PERMANENT_TYPES.has(t)) ?? false;
  (permanent ? s.zones.battlefield : s.zones.graveyard).push({ ...item, tapped: false });
}

/** The choice a step needs right now, or undefined if it can run straight away. */
function question(s: GameState, step: Step): Pending | undefined {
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
    case 'fetchLand': {
      const types = (s.resolving?.vars.types ?? []) as string[];
      const options = s.zones.library
        .filter((c) => types.some((t) => new RegExp(`\\b${t}\\b`).test(findDef(c.name)?.subtypes ?? '')))
        .map((c) => c.id);
      if (!options.length) return undefined;
      return { kind: 'pick', prompt: `Search for ${types.map((t) => `an ${t}`).join(' or ')} card.`.replace(/\ban ([^AEIOU])/g, 'a $1'), options, min: 1, max: 1 };
    }
    case 'putBack': {
      const n = Math.min(step.n, s.zones.hand.length);
      if (!n) return undefined;
      return { kind: 'order', prompt: `Put ${n} card${n === 1 ? '' : 's'} from your hand on top of your library. The first one you pick goes on top.`, options: s.zones.hand.map((c) => c.id), min: n, max: n };
    }
    default:
      return undefined;
  }
}

function surveilPrompt(s: GameState, ids: string[]): string {
  const shown = ids.map((id) => s.zones.library.find((c) => c.id === id)!.name).join(', ');
  return `Surveil: ${shown} ${ids.length === 1 ? 'is' : 'are'} on top. Pick any to put in your graveyard, or keep ${ids.length === 1 ? 'it' : 'them'}.`;
}

function run(s: GameState, step: Step): void {
  switch (step.op) {
    case 'draw': drawCards(s, step.n); return;
    case 'loseLife': s.life -= step.n; return;
    case 'addMana': for (const c of step.mana) s.mana[c] += 1; return;
    case 'mill': s.zones.graveyard.push(...s.zones.library.splice(0, step.n)); return;
    case 'note': s.log.push(step.text); return;
    case 'shuffle': shuffleLibrary(s); return;
    default: return; // choice steps with nothing to look at
  }
}

function answer(s: GameState, step: Step, picks: string[]): void {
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
    case 'fetchLand': {
      s.zones.battlefield.push({ ...take(picks[0]!), tapped: false });
      return;
    }
    case 'putBack': {
      const hand = s.zones.hand;
      const cards = picks.map((id) => hand.splice(hand.findIndex((c) => c.id === id), 1)[0]!);
      lib.unshift(...cards);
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
