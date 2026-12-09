import { emptyState, type CardInstance, type GameState, type Zone } from '../src/state';

let n = 0;
export function inst(name: string, tapped = false): CardInstance {
  n += 1;
  return { id: `t${n}`, name, tapped };
}

/** Build a state from zone → card names. */
export function stateWith(zones: Partial<Record<Zone, string[]>>, patch: Partial<GameState> = {}): GameState {
  const s = emptyState();
  for (const [z, names] of Object.entries(zones) as [Zone, string[]][]) s.zones[z] = names.map((nm) => inst(nm));
  return { ...s, ...patch };
}

export function names(cs: CardInstance[]): string[] {
  return cs.map((c) => c.name);
}

export function deepFreeze<T>(o: T): T {
  if (o && typeof o === 'object') {
    Object.freeze(o);
    for (const v of Object.values(o)) deepFreeze(v);
  }
  return o;
}
