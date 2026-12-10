import { artFor } from '../cards/art';
import { findCard } from '../cards/index';
import type { CardDef } from '../cards/types';
import type { CardInstance } from '../state';
import { manaCost } from './cardSheet';
import { h } from './dom';

// Words too long for a tile even at the smallest name size, with a soft hyphen where they may break.
const BREAKS: Record<string, string> = { Necrodominance: 'Necro\u00ADdominance', Manamorphose: 'Mana\u00ADmorphose' };
const shownName = (name: string) => name.split(' ').map((w) => BREAKS[w] ?? w).join(' ');

export interface TileOpts { onTap: () => void; extra: readonly CardDef[]; lifted?: boolean }

/** A card on the table: its art (or its type) with cost pips and name. Tapped cards lie sideways. */
export function tile(c: CardInstance, opts: TileOpts): HTMLElement {
  const def = c.kind ? undefined : findCard(c.name, opts.extra);
  const type = c.kind === 'opponent' ? 'Opponent' : c.kind === 'trigger' ? 'Trigger' : (def?.types.join(' ') ?? '');
  const art = c.kind ? undefined : artFor(c.name);
  const cls = ['tile', art && 'has-art', c.tapped && 'tapped', opts.lifted && 'lifted', c.kind === 'opponent' && 'opp-item', c.kind === 'trigger' && 'trigger'].filter(Boolean).join(' ');
  return h('button', {
    class: cls, 'data-id': c.id, 'data-name': c.name,
    'aria-label': `${c.name}${c.tapped ? ', tapped' : ''}${c.uncounterable ? ', can\'t be countered' : ''}`,
    'aria-pressed': opts.lifted ? 'true' : null,
    onclick: opts.onTap,
  },
  art ? h('img', { class: 'tile-art', src: art.art, alt: '', draggable: 'false' }) : null,
  def?.cost ? manaCost(def.cost) : null,
  h('span', { class: 'tile-name' }, shownName(c.name)),
  type && !art ? h('span', { class: 'tile-type' }, type) : null);
}
