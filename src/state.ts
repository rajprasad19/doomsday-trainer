import type { ManaColor } from './cards/types';

export type Zone = 'hand' | 'battlefield' | 'graveyard' | 'library' | 'exile' | 'stack';
/** Your main phase, or the opponent's turn after you pass (instants only; then you untap and draw). */
export type Step = 'main' | 'oppEnd';
export type ManaPool = Record<ManaColor, number>;
export type InteractionId = 'force' | 'daze' | 'removal' | 'stifle' | 'surgical' | 'mindbreak' | 'counterspell' | 'discard' | 'none';

export interface CardInstance {
  id: string;
  name: string;
  tapped: boolean;
  /** Absent for a real card; triggers and opponent spells live on the stack only. */
  kind?: 'trigger' | 'opponent';
  /** Trigger: id of the card it came from. */
  source?: string;
  /** Id of the stack item or permanent this targets. */
  target?: string;
  /** Cast with Cavern of Souls mana. */
  uncounterable?: boolean;
  /** Trigger or ability: the script it resolves with (see scripts.ts). */
  script?: string;
  /** Cast with flashback: exiled instead of going to the graveyard. */
  flashback?: boolean;
}

export type PendingKind = 'pick' | 'order' | 'scry' | 'color' | 'name' | 'yesno' | 'pile';
/** A decision the player must make before anything else happens. */
export interface Pending { kind: PendingKind; prompt: string; options: string[]; min: number; max: number }
/** Where a resolving script has paused. */
export interface Resolving { itemId: string; script: string; pc: number; vars: Record<string, string | number | string[]> }
export interface Outcome { result: 'won' | 'lost'; reason: string }

export interface GameState {
  /** library[0] is the top card; the last card on the stack is the top of the stack. */
  zones: Record<Zone, CardInstance[]>;
  life: number;
  storm: number;
  mana: ManaPool;
  step: Step;
  interaction: InteractionId[];
  notes: string[];
  pileLocked: boolean;
  /** The drill lets you pass the turn once (pass-the-turn lines); missing means no. */
  canPass?: boolean;
  pending?: Pending;
  resolving?: Resolving;
  /** The opponent's interaction, held as cards; each is used once. */
  oppHand: InteractionId[];
  outcome?: Outcome;
  /** Seed for shuffles and random orders; advanced by nextRandom. */
  seed: number;
  /** What happened, newest last (opponent responses, by-hand reminders). */
  log: string[];
  /** Tools used that skip the rules (Cast anyway, Add mana, moving a card by hand…), oldest first. */
  overrides?: string[];
}

/** Note a tool that skips the rules; Check shows these. Mutates `s`. */
export function markOverride(s: GameState, line: string): void {
  (s.overrides ??= []).push(line);
}

export const ZONES: Zone[] = ['stack', 'battlefield', 'hand', 'graveyard', 'exile', 'library'];
export const MANA_COLORS: ManaColor[] = ['W', 'U', 'B', 'R', 'G', 'C'];

export function emptyMana(): ManaPool {
  return { W: 0, U: 0, B: 0, R: 0, G: 0, C: 0 };
}

export function emptyState(): GameState {
  return {
    zones: { hand: [], battlefield: [], graveyard: [], library: [], exile: [], stack: [] },
    life: 20, storm: 0, mana: emptyMana(), step: 'main',
    interaction: [], notes: [], pileLocked: false,
    oppHand: [], seed: 1, log: [],
  };
}

export function findInstance(s: GameState, id: string): { zone: Zone; index: number; card: CardInstance } | undefined {
  for (const zone of ZONES) {
    const index = s.zones[zone].findIndex((c) => c.id === id);
    if (index >= 0) return { zone, index, card: s.zones[zone][index]! };
  }
  return undefined;
}
