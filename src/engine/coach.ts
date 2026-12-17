import { canPassTurn, type Action } from '../actions';
import { findCard } from '../cards/index';
import type { CardDef } from '../cards/types';
import type { GameState } from '../state';
import { devotionToBlue, landColors } from './cost';
import { castCheck, hasSubtype, isBlue, isLand, petalPlan } from './play';

// What the banner says and which moves a tapped card offers. Pure: reads the state only.

export type CoachButton = { label: string; kind: 'resolve' | 'startTurn' | 'passTurn' | 'buildPile' | 'check' };
/** `needs`: the UI asks for this before dispatching (a colour, a land to sacrifice or return, a card to exile). */
export interface Move { label: string; action: Action; primary?: boolean; warn?: string; needs?: 'color' | 'land' | 'exile' }

const ORACLE = "Thassa's Oracle";
const PASS_TEXT = 'Keep playing, or pass the turn. On their turn you can still cast instants; then you untap and draw.';
const RESOLVE: CoachButton = { label: 'Resolve', kind: 'resolve' };

/** The banner: one sentence (and maybe one button) from the first case that applies. */
export function coach(s: GameState, extra: readonly CardDef[] = []): { text: string; button?: CoachButton } {
  if (s.pending) return { text: s.pending.prompt };
  if (s.outcome) {
    return { text: s.outcome.result === 'won' ? 'You won.' : `You lost: ${s.outcome.reason}`, button: { label: 'Check', kind: 'check' } };
  }
  if (noWinLeft(s, extra)) return { text: NO_WIN_LEFT, button: { label: 'Check', kind: 'check' } };
  const top = s.zones.stack[s.zones.stack.length - 1];
  if (top?.kind === 'opponent') return { text: `${s.log[s.log.length - 1] ?? `Opponent casts ${top.name}.`} Respond, or Resolve.`, button: RESOLVE };
  if (!s.pileLocked && s.zones.stack.some((c) => c.name === 'Doomsday')) {
    const goal = s.step === 'main' && !s.canPass ? 'win this turn' : 'win';
    return { text: `Goal: ${goal} with Thassa's Oracle. Resolve Doomsday and build your pile.`, button: { label: 'Resolve Doomsday', kind: 'buildPile' } };
  }
  if (top) return { text: `Resolve ${top.name}.`, button: RESOLVE };
  if (s.pileLocked && s.step === 'oppEnd') return { text: 'Start your turn: untap, then draw.', button: { label: 'Start my turn', kind: 'startTurn' } };
  // The devotion the Oracle will see once it is on the battlefield.
  const d = devotionToBlue(s, extra) + 2;
  const n = s.zones.library.length;
  const oracle = s.zones.hand.find((c) => c.name === ORACLE);
  if (oracle && n <= d && petalPlan(s, oracle.id, extra)) return { text: "Cast Thassa's Oracle to win." };
  if (canPassTurn(s)) return { text: PASS_TEXT, button: { label: 'Pass the turn', kind: 'passTurn' } };
  return { text: `Library ${n} · devotion ${d}. Get ${n} down to ${d} or less.` };
}

/** A card's moves, best first; [] when it has none (or a choice is waiting). */
export function mainMoves(s: GameState, id: string, extra: readonly CardDef[] = []): Move[] {
  if (s.pending || s.outcome) return [];
  const moves = movesFor(s, id, extra);
  if (moves[0]) moves[0].primary = true;
  return moves;
}

/** "Cast anyway" and "Flashback anyway": casts that skip the cost and timing checks, kept out of the main moves. */
export function anywayMoves(s: GameState, id: string, extra: readonly CardDef[] = []): Move[] {
  if (s.pending || s.outcome) return [];
  const inHand = s.zones.hand.find((c) => c.id === id);
  if (inHand) {
    const def = findCard(inHand.name, extra);
    if (isLand(def)) return [];
    const check = castCheck(s, id, undefined, extra);
    if (check.ok) return [];
    const top = s.zones.stack[s.zones.stack.length - 1];
    const target = /Counter target/.test(def?.text ?? '') && top ? { targetId: top.id } : {};
    return [{ label: 'Cast anyway', action: { type: 'cast', id, force: true, ...target }, warn: check.problems.join(' ') }];
  }
  const dead = s.zones.graveyard.find((c) => c.id === id);
  if (!dead || !/Flashback—/.test(findCard(dead.name, extra)?.text ?? '')) return [];
  const check = castCheck(s, id, 'flashback', extra);
  if (check.ok) return [];
  return [{ label: 'Flashback anyway', action: { type: 'cast', id, mode: 'flashback', force: true }, warn: check.problems.join(' ') }];
}

const NO_WIN_LEFT = "You can't win from here: no card that wins is left in your hand, library or on the stack.";
const WINS = /win the game/i;

/**
 * True once the pile is locked and no card that says "win the game" is left in your hand, your
 * library or on the stack (a trigger counts by its source). On the battlefield such a card still
 * counts (Jace), except Thassa's Oracle: its win is an enters trigger that has already happened.
 * Narrow on purpose: it misses some dead ends rather than call a live game lost.
 */
export function noWinLeft(s: GameState, extra: readonly CardDef[] = []): boolean {
  if (!s.pileLocked || s.outcome || s.pending) return false;
  const wins = (name: string) => WINS.test(findCard(name, extra)?.text ?? '');
  const onStack = s.zones.stack.filter((c) => c.kind !== 'opponent').map((c) => (c.kind === 'trigger' ? c.name.replace(/ trigger$/, '') : c.name));
  const live = [
    ...s.zones.hand.map((c) => c.name),
    ...s.zones.library.map((c) => c.name),
    ...onStack,
    ...s.zones.battlefield.filter((c) => !c.kind && c.name !== ORACLE).map((c) => c.name),
  ];
  return !live.some(wins);
}

function movesFor(s: GameState, id: string, extra: readonly CardDef[]): Move[] {
  const inHand = s.zones.hand.find((c) => c.id === id);
  if (inHand) return handMoves(s, id, findCard(inHand.name, extra), extra);
  const perm = s.zones.battlefield.find((c) => c.id === id);
  if (perm) return permanentMoves(id, perm.name, perm.tapped, findCard(perm.name, extra), extra);
  const dead = s.zones.graveyard.find((c) => c.id === id);
  if (dead) return flashbackMoves(s, id, findCard(dead.name, extra), extra);
  return [];
}

function handMoves(s: GameState, id: string, def: CardDef | undefined, extra: readonly CardDef[]): Move[] {
  if (isLand(def)) return [{ label: 'Play land', action: { type: 'playLand', id } }];
  const text = def?.text ?? '';
  const top = s.zones.stack[s.zones.stack.length - 1];
  const target = /Counter target/.test(text) && top ? { targetId: top.id } : {};
  const moves: Move[] = [];

  // Cycling first: it is why a cycler is in the deck.
  const life = /Cycling—Pay (\d+) life/.exec(text);
  const mana = /Cycling ((?:\{[^}]+\})+)/.exec(text);
  if (life) moves.push({ label: `Cycle (${life[1]} life)`, action: { type: 'activate', id, ability: 'cycle' } });
  else if (/Cycling—Sacrifice a land/.test(text)) moves.push({ label: 'Cycle (sacrifice a land)', action: { type: 'activate', id, ability: 'cycle' }, needs: 'land' });
  else if (mana) moves.push({ label: `Cycle (${mana[1]})`, action: { type: 'activate', id, ability: 'cycle' } });

  const check = castCheck(s, id, undefined, extra);
  const cost = def?.cost ? `Cast (${def.cost})` : 'Cast';
  if (check.ok) moves.push({ label: cost, action: { type: 'cast', id, ...target } });
  else {
    const petals = petalPlan(s, id, extra);
    if (petals?.length) {
      const label = petals.length === 1 ? 'Cast (sacrifice Lotus Petal)' : `Cast (sacrifice ${petals.length} Lotus Petals)`;
      moves.push({ label, action: { type: 'cast', id, petals, ...target } });
    }
  }

  const others = s.zones.hand.filter((c) => c.id !== id);
  const name = def?.name ?? '';
  if (['Force of Will', 'Force of Negation'].includes(name) && castCheck(s, id, 'alt', extra).ok && others.some((c) => isBlue(findCard(c.name, extra)))) {
    const label = name === 'Force of Will' ? 'Cast free (exile a blue card, 1 life)' : 'Cast free (exile a blue card)';
    moves.push({ label, action: { type: 'cast', id, mode: 'alt', ...target }, needs: 'exile' });
  }
  if (name === 'Daze' && s.zones.battlefield.some((c) => hasSubtype(findCard(c.name, extra), 'Island'))) {
    moves.push({ label: 'Cast free (return an Island)', action: { type: 'cast', id, mode: 'alt', ...target }, needs: 'land' });
  }
  if (/\/P\}/.test(def?.cost ?? '') && castCheck(s, id, 'life', extra).ok) {
    const pips = (def?.cost.match(/\/P\}/g) ?? []).length;
    moves.push({ label: `Cast for ${2 * pips} life`, action: { type: 'cast', id, mode: 'life', ...target } });
  }
  return moves;
}

function permanentMoves(id: string, name: string, tapped: boolean, def: CardDef | undefined, extra: readonly CardDef[]): Move[] {
  const text = def?.text ?? '';
  if (/Discard your hand, Sacrifice/.test(text)) return [{ label: 'Crack for 3 mana', action: { type: 'activate', id, ability: 'crack' }, needs: 'color' }];
  if (tapped) return [];
  if (/Sacrifice this artifact: Add one mana of any color/.test(text)) {
    return [{ label: 'Sacrifice for mana', action: { type: 'activate', id, ability: 'sacMana' }, needs: 'color' }];
  }
  if (/Sacrifice this land: Search your library/.test(text)) return [{ label: 'Crack (1 life)', action: { type: 'activate', id, ability: 'fetch' } }];
  return landColors(name, extra).map((color) => ({ label: `Tap for ${color}`, action: { type: 'activate', id, ability: 'mana', color } }));
}

function flashbackMoves(s: GameState, id: string, def: CardDef | undefined, extra: readonly CardDef[]): Move[] {
  const fb = /Flashback—(.+)$/m.exec(def?.text ?? '');
  if (!fb) return [];
  const check = castCheck(s, id, 'flashback', extra);
  const cost = fb[1]!.replace(/\.$/, '').replace(/Pay (\d+) life/, '$1 life');
  return check.ok ? [{ label: `Flashback (${cost})`, action: { type: 'cast', id, mode: 'flashback' } }] : [];
}
