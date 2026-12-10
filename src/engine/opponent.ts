import type { CardDef } from '../cards/types';
import { INTERACTIONS } from '../interactions';
import type { CardInstance, GameState, InteractionId } from '../state';
import { spareMana } from './cost';

// The opponent's fixed rules, in the spec's priority order. At each hook only the first rule
// that applies fires. Each hook mutates the reducer's clone.

const ORACLE = "Thassa's Oracle";
const ORACLE_TRIGGER = `enters: ${ORACLE}`;
/** What the discard rule takes from your hand, best first. */
const DISCARD_PRIORITY = [ORACLE, 'Force of Will', 'Daze', 'Pact of Negation'];

const has = (s: GameState, i: InteractionId) => s.oppHand.includes(i);

/** They cast `which` from their hand at `target`: it goes on the stack and the log says so. */
function respond(s: GameState, which: InteractionId, target: CardInstance, note = ''): void {
  s.oppHand.splice(s.oppHand.indexOf(which), 1);
  const { label } = INTERACTIONS[which];
  s.zones.stack.push({ id: `opp${s.log.length}`, name: label, tapped: false, kind: 'opponent', target: target.id, script: `opp: ${which}` });
  s.log.push(`Opponent casts ${label} on ${target.name}.${note}`);
}

/** Rule 1: at the start of the drill, discard takes the Oracle, else your protection. */
export function opponentOnStart(s: GameState): void {
  if (!has(s, 'discard')) return;
  s.oppHand.splice(s.oppHand.indexOf('discard'), 1);
  const hand = s.zones.hand;
  const name = DISCARD_PRIORITY.find((n) => hand.some((c) => c.name === n));
  if (!name) return void s.log.push('Opponent casts Discard: nothing worth taking.');
  const card = hand.splice(hand.findIndex((c) => c.name === name), 1)[0]!;
  s.zones.graveyard.push({ ...card, tapped: false });
  s.log.push(`Opponent casts Discard: you discard ${name}.`);
}

/** Rules 3–6: you just cast the spell `spellId`. */
export function opponentOnCast(s: GameState, spellId: string, extra: readonly CardDef[] = []): void {
  const spell = s.zones.stack.find((c) => c.id === spellId);
  if (!spell) return;
  const oracle = spell.name === ORACLE;
  const counterable = !spell.uncounterable;
  if (has(s, 'mindbreak') && s.storm >= 3) return respond(s, 'mindbreak', spell);
  if (has(s, 'force') && oracle && counterable) return respond(s, 'force', spell);
  if (has(s, 'counterspell') && oracle && counterable) return respond(s, 'counterspell', spell, ' They have two lands untapped.');
  if (has(s, 'daze') && counterable && (oracle || spareMana(s, extra) === 0)) return respond(s, 'daze', spell);
}

/** Rules 7–8: a trigger of yours just went on the stack. */
export function opponentOnTrigger(s: GameState, triggerId: string): void {
  const trigger = s.zones.stack.find((c) => c.id === triggerId);
  if (trigger?.script !== ORACLE_TRIGGER) return;
  if (has(s, 'stifle')) return respond(s, 'stifle', trigger);
  const oracle = s.zones.battlefield.find((c) => c.id === trigger.source);
  if (has(s, 'removal') && oracle) return respond(s, 'removal', oracle);
}

/** Rule 2: Doomsday just resolved and is in your graveyard. */
export function opponentOnDoomsday(s: GameState): void {
  const dd = [...s.zones.graveyard].reverse().find((c) => c.name === 'Doomsday');
  if (has(s, 'surgical') && dd) respond(s, 'surgical', dd);
}
