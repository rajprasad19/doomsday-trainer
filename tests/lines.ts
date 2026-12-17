import { reduce, type Action } from '../src/actions';
import { findCard } from '../src/cards/index';
import type { ManaColor } from '../src/cards/types';
import { parseDecklist } from '../src/decklist';
import { DEFAULT_LIST_TEXT } from '../src/defaultList';
import { buildFromTemplate } from '../src/scenarios/build';
import type { ScenarioTemplate } from '../src/scenarios/types';
import type { CardInstance, GameState, Zone } from '../src/state';

const stock = parseDecklist(DEFAULT_LIST_TEXT);

/** The default list, plus one of each card a reference needs that the list lacks. */
export function deckFor(t: ScenarioTemplate, pile: readonly string[]): ReturnType<typeof parseDecklist> {
  const built = buildFromTemplate(t, stock, 1);
  const missing = built.ok ? (built.hidden.find((h) => h.ref.pile === pile)?.missing ?? []) : [];
  return missing.length ? parseDecklist(`${missing.map((n) => `1 ${n}`).join('\n')}\n${DEFAULT_LIST_TEXT}`) : stock;
}

/**
 * Play a reference line through the engine. Steps use card names, never ids:
 *   pile A|B|C|D|E           resolve Doomsday and lock in that pile (top first)
 *   passTurn | startTurn | resolve | draw
 *   cast X [alt|life|flashback] [exile=Y] [return=Y] [target=Y]
 *       (a counter with no target= aims at the top of the stack; Daze alt returns your first Island)
 *   cycle X [sac=Y] | sac X U | crack X U | fetch X | play X
 *   choose A|B | choose none | choose all | choose yes | choose shuffle
 * Each name maps to the first matching instance in the zone the verb reads.
 */
export function playLine(t: ScenarioTemplate, steps: string[], deck = stock): GameState {
  const built = buildFromTemplate(t, deck, 1);
  if (!built.ok) throw new Error(`${t.id} needs ${built.missing.join(', ')}`);
  let s = built.state;
  steps.forEach((step, i) => {
    try {
      for (const a of toActions(s, step)) s = reduce(s, a);
    } catch (e) {
      throw new Error(`${t.id} step ${i + 1} "${step}": ${(e as Error).message}\nlog: ${s.log.join(' / ')}`);
    }
  });
  return s;
}

function find(cards: CardInstance[], name: string, skip: string[] = []): CardInstance {
  const c = cards.find((x) => x.name === name && !skip.includes(x.id));
  if (!c) throw new Error(`no ${name} in [${cards.map((x) => x.name).join(', ')}]`);
  return c;
}
const inZone = (s: GameState, z: Zone, name: string) => find(s.zones[z], name).id;

function toActions(s: GameState, step: string): Action[] {
  const sp = step.indexOf(' ');
  const verb = sp < 0 ? step : step.slice(0, sp);
  let rest = sp < 0 ? '' : step.slice(sp + 1);
  const opts: Record<string, string> = {};
  rest = rest.replace(/ (\w+)=(.+?)(?= \w+=|$)/g, (_m, k: string, v: string) => { opts[k] = v; return ''; });
  switch (verb) {
    case 'startTurn': return [{ type: 'startTurn' }];
    case 'passTurn': return [{ type: 'passTurn' }];
    case 'resolve': return [{ type: 'resolveTop' }];
    case 'draw': return [{ type: 'draw' }];
    case 'pile': {
      const pool = [...s.zones.library, ...s.zones.graveyard];
      const used: string[] = [];
      for (const n of rest.split('|')) used.push(find(pool, n, used).id);
      return [{ type: 'resolveTop' }, { type: 'choose', picks: used }];
    }
    case 'cast': {
      const m = / (alt|life|flashback)$/.exec(rest);
      const mode = m?.[1] as 'alt' | 'life' | 'flashback' | undefined;
      const name = m ? rest.slice(0, m.index) : rest;
      const id = inZone(s, mode === 'flashback' ? 'graveyard' : 'hand', name);
      const a: Extract<Action, { type: 'cast' }> = { type: 'cast', id };
      if (mode) a.mode = mode;
      if (opts.exile) a.exileId = find(s.zones.hand, opts.exile, [id]).id;
      if (opts.return) a.returnId = inZone(s, 'battlefield', opts.return);
      else if (mode === 'alt' && name === 'Daze') a.returnId = s.zones.battlefield.find((c) => /\bIsland\b/.test(findCard(c.name)?.subtypes ?? ''))?.id;
      if (opts.target) a.targetId = inZone(s, 'stack', opts.target);
      else if (/Counter target/.test(findCard(name)?.text ?? '')) a.targetId = s.zones.stack[s.zones.stack.length - 1]?.id;
      return [a];
    }
    case 'cycle': {
      const a: Action = { type: 'activate', id: inZone(s, 'hand', rest), ability: 'cycle' };
      if (opts.sac) a.sacId = inZone(s, 'battlefield', opts.sac);
      return [a];
    }
    case 'sac':
    case 'crack': {
      const color = rest.slice(-1) as ManaColor;
      return [{ type: 'activate', id: inZone(s, 'battlefield', rest.slice(0, -2)), ability: verb === 'sac' ? 'sacMana' : 'crack', color }];
    }
    case 'fetch': return [{ type: 'activate', id: inZone(s, 'battlefield', rest), ability: 'fetch' }];
    case 'play': return [{ type: 'playLand', id: inZone(s, 'hand', rest) }];
    case 'choose': {
      const p = s.pending;
      if (!p) throw new Error('nothing to choose');
      if (rest === 'none') return [{ type: 'choose', picks: [] }];
      if (rest === 'all') return [{ type: 'choose', picks: p.options.slice(0, p.max) }];
      const everywhere = Object.values(s.zones).flat();
      const used: string[] = [];
      for (const n of rest.split('|')) {
        if (p.options.includes(n)) { used.push(n); continue; }
        used.push(find(everywhere.filter((c) => p.options.includes(c.id)), n, used).id);
      }
      return [{ type: 'choose', picks: used }];
    }
    default: throw new Error(`unknown step verb "${verb}"`);
  }
}
