import type { GameState } from '../state';

// The opponent's fixed rules (Task 7). Each hook mutates the reducer's clone.

/** You just cast the spell `id`; the opponent may respond. */
export function opponentOnCast(_s: GameState, _id: string): void {}

/** A trigger `id` of yours just went on the stack; the opponent may respond. */
export function opponentOnTrigger(_s: GameState, _id: string): void {}

/** Doomsday just resolved and is in your graveyard. */
export function opponentOnDoomsday(_s: GameState): void {}
