import { findCard } from './cards/index';
import type { GameState } from './state';

const LED = "Lion's Eye Diamond";

/** Does this card, on the battlefield or in hand, give black mana in this approximation? */
export function makesBlack(name: string): boolean {
  if (name === LED) return false;
  return findCard(name)?.produces?.includes('B') ?? false;
}

/**
 * How much black mana you could make right now. An approximation, not the rules:
 * floating B, +1 per untapped permanent that makes B, +1 per Lotus Petal in hand,
 * then +2 per Dark Ritual in hand once there is at least 1. LED and fetch lands
 * don't count.
 */
export function blackManaAvailable(s: GameState): number {
  let total = s.mana.B;
  for (const c of s.zones.battlefield) if (!c.tapped && c.name !== 'Dark Ritual' && makesBlack(c.name)) total += 1;
  total += s.zones.hand.filter((c) => c.name === 'Lotus Petal').length;
  const rituals = s.zones.hand.filter((c) => c.name === 'Dark Ritual').length;
  if (total >= 1) total += 2 * rituals;
  return total;
}
