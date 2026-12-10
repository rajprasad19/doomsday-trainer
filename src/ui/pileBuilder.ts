import { pileRequirement } from '../actions';
import type { CardInstance, GameState } from '../state';
import { h } from './dom';

/**
 * Doomsday's choice: pick `pileRequirement` cards from library + graveyard, top first.
 * `picked` holds instance ids and is mutated in place, so the caller keeps the draft across re-renders.
 */
export function renderPileBuilder(host: HTMLElement, s: GameState, onLock: (ids: string[]) => void, picked: string[] = []): void {
  const need = pileRequirement(s);
  const pool: CardInstance[] = [...s.zones.library, ...s.zones.graveyard];
  const byId = new Map(pool.map((c) => [c.id, c]));
  const fromGraveyard = new Set(s.zones.graveyard.map((c) => c.id));
  // Drop anything that left the pool (e.g. after an undo).
  for (let i = picked.length - 1; i >= 0; i--) if (!byId.has(picked[i]!)) picked.splice(i, 1);

  const draw = () => {
    const chosen = new Set(picked);
    const groups = new Map<string, CardInstance[]>();
    for (const c of pool) groups.set(c.name, [...(groups.get(c.name) ?? []), c]);
    const names = [...groups.keys()].sort((a, b) => a.localeCompare(b));
    const full = picked.length >= need;

    const poolButtons = names.map((name) => {
      const left = groups.get(name)!.filter((c) => !chosen.has(c.id));
      const inGy = left.filter((c) => fromGraveyard.has(c.id)).length;
      return h('li', {}, h('button', {
        'data-name': name,
        disabled: left.length === 0 || full,
        onclick: () => {
          // Library copies first; graveyard copies only once those run out.
          const next = left.find((c) => !fromGraveyard.has(c.id)) ?? left[0];
          if (next) { picked.push(next.id); draw(); }
        },
      }, h('span', {}, name), h('span', { class: 'count' }, ` ×${left.length}`), inGy ? h('span', { class: 'hint small' }, ` (${inGy} in graveyard)`) : null));
    });

    const move = (i: number, j: number) => { [picked[i], picked[j]] = [picked[j]!, picked[i]!]; draw(); };
    const slots = picked.map((id, i) => h('li', {},
      h('span', { class: 'slot-num' }, String(i + 1)),
      h('span', { class: 'slot-name' }, byId.get(id)!.name),
      h('span', { class: 'slot-actions' },
        h('button', { class: 'small', 'aria-label': 'Move up', disabled: i === 0, onclick: () => move(i, i - 1) }, '↑'),
        h('button', { class: 'small', 'aria-label': 'Move down', disabled: i === picked.length - 1, onclick: () => move(i, i + 1) }, '↓'),
        h('button', { class: 'small', 'aria-label': 'Remove', onclick: () => { picked.splice(i, 1); draw(); } }, '✕')),
    ));

    host.replaceChildren(
      h('h2', {}, 'Build your pile'),
      h('p', { class: 'hint' }, need === 5
        ? 'Pick five cards from your library and graveyard. Card 1 is the top of your library.'
        : `Only ${need} card${need === 1 ? '' : 's'} left to choose from: they all go in the pile.`),
      h('div', { class: 'pile-columns' },
        h('div', {}, h('h3', {}, `Pile ${picked.length}/${need}`),
          picked.length ? h('ol', { class: 'pile-slots' }, slots) : h('p', { class: 'empty' }, 'Tap a card name to add it.')),
        h('div', {}, h('h3', {}, 'Your cards'), h('ul', { class: 'pool' }, poolButtons)),
      ),
      h('div', { class: 'row' },
        h('button', { class: 'primary', disabled: picked.length !== need, onclick: () => onLock([...picked]) }, 'Lock in pile')),
    );
  };

  host.classList.add('pile-builder');
  host.dataset.need = String(need);
  draw();
}
