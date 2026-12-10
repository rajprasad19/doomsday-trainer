import { normalizeName } from '../cards/index';
import type { ManaColor } from '../cards/types';

/**
 * One step of a card's effect. Steps that need a decision pause the runner with
 * `state.pending` and finish when the player answers with `choose`.
 */
export type Step =
  | { op: 'draw'; n: number }
  | { op: 'loseLife'; n: number }
  | { op: 'addMana'; mana: ManaColor[] }
  /** Look at the top n; the picks go to the graveyard. */
  | { op: 'surveil'; n: number }
  /** Look at the top n; the picks stay on top in that order, the rest go to the bottom. */
  | { op: 'scry'; n: number }
  /** Look at the top n; put them back in any order, or shuffle. */
  | { op: 'ponder'; n: number }
  /** Put n cards from your hand on top; the first pick ends up on top. */
  | { op: 'putBack'; n: number }
  | { op: 'mill'; n: number }
  /** Pick a land from the library whose subtypes match `vars.types`; it enters untapped. */
  | { op: 'fetchLand' }
  | { op: 'shuffle' }
  | { op: 'note'; text: string }
  /** A special case handled by name in run.ts. */
  | { op: 'custom'; fn: string };

const B = 'B' as const;

const BY_NAME: Record<string, Step[]> = {
  'Dark Ritual': [{ op: 'addMana', mana: [B, B, B] }],
  "Night's Whisper": [{ op: 'draw', n: 2 }, { op: 'loseLife', n: 2 }],
  Consider: [{ op: 'surveil', n: 1 }, { op: 'draw', n: 1 }],
  Brainstorm: [{ op: 'draw', n: 3 }, { op: 'putBack', n: 2 }],
  Ponder: [{ op: 'ponder', n: 3 }, { op: 'draw', n: 1 }],
  Preordain: [{ op: 'scry', n: 2 }, { op: 'draw', n: 1 }],
  Opt: [{ op: 'scry', n: 1 }, { op: 'draw', n: 1 }],
  // Triggers and abilities: keyed "trigger: <what>" (see scriptKey in play.ts).
  'trigger: cycling': [{ op: 'draw', n: 1 }],
  'trigger: fetch': [{ op: 'fetchLand' }, { op: 'shuffle' }],
};

export const SCRIPTS: Record<string, Step[]> = Object.fromEntries(
  Object.entries(BY_NAME).map(([name, steps]) => [normalizeName(name), steps]),
);

export function scriptFor(name: string): Step[] | undefined {
  return SCRIPTS[normalizeName(name)];
}
