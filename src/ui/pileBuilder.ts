import { pileRequirement } from '../actions';
import { findCard } from '../cards/index';
import type { CardDef } from '../cards/types';
import type { CardInstance, GameState } from '../state';
import { h } from './dom';

/**
 * Doomsday's choice: pick `pileRequirement` cards from library + graveyard, top first.
 * `picked` holds instance ids and is mutated in place, so the caller keeps the draft across re-renders.
 */
/** The pool's groups, by the job a card does in a pile. */
const JOBS: { name: string; has: (tags: readonly string[]) => boolean }[] = [
  { name: 'Wins', has: (t) => t.includes('wincon') },
  { name: 'Draw and cycle', has: (t) => t.includes('cantrip') || t.includes('free') },
  { name: 'Mana', has: (t) => t.includes('mana') },
];

export function jobOf(name: string, extra: readonly CardDef[] = []): string {
  const tags = findCard(name, extra)?.tags ?? [];
  return JOBS.find((j) => j.has(tags))?.name ?? 'Everything else';
}

export function renderPileBuilder(host: HTMLElement, s: GameState, onLock: (ids: string[]) => void, picked: string[] = [], extra: readonly CardDef[] = []): void {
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

    const poolButton = (name: string) => {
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
    };
    const jobs = [...JOBS.map((j) => j.name), 'Everything else'];
    const poolGroups = jobs.map((job) => {
      const inJob = names.filter((n) => jobOf(n, extra) === job);
      return inJob.length ? h('div', { class: 'pool-group' }, h('h4', {}, job), h('ul', { class: 'pool' }, inJob.map(poolButton))) : null;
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

    // The banner above the sheet gives the instruction; the sheet adds only what the banner doesn't.
    // Once the pile is full every pool button is disabled, so the pool gives way to one line.
    host.replaceChildren(
      ...(need < 5 ? [h('p', { class: 'hint' }, `Only ${need} card${need === 1 ? '' : 's'} left to choose from: they all go in the pile.`)] : []),
      h('div', { class: 'pile-columns' },
        h('div', {}, h('h3', {}, `Pile ${picked.length}/${need}, top card first`),
          picked.length ? h('ol', { class: 'pile-slots' }, slots) : h('p', { class: 'empty' }, 'Tap a card name to add it.')),
        full
          ? h('p', { class: 'hint pool-full' }, `All ${need} picked. Tap ✕ on a card to swap it.`)
          : h('div', {}, h('h3', {}, 'Your cards'), poolGroups),
      ),
      h('div', { class: 'row lock-row' },
        h('button', { class: 'primary', disabled: picked.length !== need, onclick: () => onLock([...picked]) }, 'Lock in pile')),
    );
  };

  host.classList.add('pile-builder');
  host.dataset.need = String(need);
  draw();
}
