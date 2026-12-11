import { normalizeName } from '../cards/index';
import type { ManaColor } from '../cards/types';

/**
 * One step of a card's effect. Steps that need a decision pause the runner with
 * `state.pending` and finish when the player answers with `choose`.
 */
export type Step =
  | { op: 'draw'; n: number }
  | { op: 'loseLife'; n: number }
  /** Add `mana`; with `threshold`, add that instead if 7+ cards are in your graveyard. */
  | { op: 'addMana'; mana: ManaColor[]; threshold?: ManaColor[] }
  /** Look at the top n; the picks go to the graveyard. */
  | { op: 'surveil'; n: number }
  /** Look at the top n; the picks stay on top in that order, the rest go to the bottom. */
  | { op: 'scry'; n: number }
  /** Look at the top n; put them back in any order, or shuffle. */
  | { op: 'ponder'; n: number }
  /**
   * Look at the top n; `keep` of them go to your hand (`keepIfInstantAndSorcery` instead if your
   * graveyard holds an instant card and a sorcery card). The rest wait for `bottomRest`.
   */
  | { op: 'dig'; n: number; keep: number; keepIfInstantAndSorcery: number }
  /** The cards `dig` left go to the bottom in the order you pick (the last pick is the very bottom). */
  | { op: 'bottomRest' }
  /** Put n cards from your hand on top; the first pick ends up on top. */
  | { op: 'putBack'; n: number }
  /**
   * Search your library (pick up to one), then shuffle. `find`: what qualifies
   * ('types' reads the land types from `vars.types`). `to`: where the card goes.
   * `maxLands`: only if you control that many lands or fewer.
   */
  | { op: 'search'; find: 'types' | 'basicLand' | 'sorcery'; to: 'battlefield' | 'battlefieldTapped' | 'top'; maxLands?: number }
  /** Name a card (from your library, hand and graveyard), mill one, draw 2 on a hit, else 1. */
  | { op: 'predict' }
  /** Note what the opponent holds. */
  | { op: 'revealOpp' }
  /** Choose a card from the opponent's hand; they discard it. */
  | { op: 'discardOpp' }
  /** Doomsday: choose the pile (top card first) from your library and graveyard; lock it in. */
  | { op: 'doomsday' }
  /** Thassa's Oracle trigger: look at the top X (devotion to blue); win if X ≥ library size. */
  | { op: 'oracle' }
  /** Counter the resolving item's target. `exile`: exile it instead of the graveyard. */
  | { op: 'counter'; exile?: boolean }
  /** Their Daze: ask "Pay {1}?"; counter the target unless you can and do. */
  | { op: 'oppDaze' }
  /** Their Mindbreak Trap: exile every spell of yours on the stack. */
  | { op: 'mindbreak' }
  /** Their removal: the target permanent goes to your graveyard. */
  | { op: 'removeTarget' }
  /** Their Surgical Extraction: exile the target from your graveyard, every card with its name from hand and library, then shuffle. */
  | { op: 'surgical' }
  | { op: 'note'; text: string };

const B = 'B' as const;
const draw = (n: number): Step => ({ op: 'draw', n });

const BY_NAME: Record<string, Step[]> = {
  Doomsday: [{ op: 'doomsday' }],
  'Dark Ritual': [{ op: 'addMana', mana: [B, B, B] }],
  'Cabal Ritual': [{ op: 'addMana', mana: [B, B, B], threshold: [B, B, B, B, B] }],
  "Night's Whisper": [draw(2), { op: 'loseLife', n: 2 }],
  Consider: [{ op: 'surveil', n: 1 }, draw(1)],
  Brainstorm: [draw(3), { op: 'putBack', n: 2 }],
  Ponder: [{ op: 'ponder', n: 3 }, draw(1)],
  'Flow State': [{ op: 'dig', n: 3, keep: 1, keepIfInstantAndSorcery: 2 }, { op: 'bottomRest' }],
  Preordain: [{ op: 'scry', n: 2 }, draw(1)],
  Opt: [{ op: 'scry', n: 1 }, draw(1)],
  'Gitaxian Probe': [{ op: 'revealOpp' }, draw(1)],
  Predict: [{ op: 'predict' }],
  'Ideas Unbound': [draw(3), { op: 'note', text: 'Discard three cards at the beginning of the next end step.' }],
  'Deep Analysis': [draw(2)],
  'Personal Tutor': [{ op: 'search', find: 'sorcery', to: 'top' }],
  'Edge of Autumn': [{ op: 'search', find: 'basicLand', to: 'battlefieldTapped', maxLands: 4 }],
  Duress: [{ op: 'discardOpp' }],
  Thoughtseize: [{ op: 'discardOpp' }, { op: 'loseLife', n: 2 }],
  'Force of Will': [{ op: 'counter' }],
  'Force of Negation': [{ op: 'counter', exile: true }],
  Daze: [{ op: 'counter' }],
  'Pact of Negation': [{ op: 'counter' }, { op: 'note', text: 'Pact: pay {3}{U}{U} next upkeep or lose. The drill ends before then.' }],
  // Triggers and abilities: keyed "trigger: <what>" or "enters: <card>" (see scriptKey in play.ts).
  'trigger: cycling': [draw(1)],
  'trigger: fetch': [{ op: 'search', find: 'types', to: 'battlefield' }],
  'enters: Undercity Sewers': [{ op: 'surveil', n: 1 }],
  "enters: Thassa's Oracle": [{ op: 'oracle' }],
  // The opponent's spells: keyed "opp: <interaction id>" (see opponent.ts).
  'opp: force': [{ op: 'counter' }],
  'opp: counterspell': [{ op: 'counter' }],
  'opp: stifle': [{ op: 'counter' }],
  'opp: daze': [{ op: 'oppDaze' }],
  'opp: mindbreak': [{ op: 'mindbreak' }],
  'opp: removal': [{ op: 'removeTarget' }],
  'opp: surgical': [{ op: 'surgical' }],
};

export const SCRIPTS: Record<string, Step[]> = Object.fromEntries(
  Object.entries(BY_NAME).map(([name, steps]) => [normalizeName(name), steps]),
);

export function scriptFor(name: string): Step[] | undefined {
  return SCRIPTS[normalizeName(name)];
}
