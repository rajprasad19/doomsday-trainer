import { artFor } from '../cards/art';
import { findCard } from '../cards/index';
import type { CardDef } from '../cards/types';
import { h, openSheet } from './dom';

/** "{1}{U}{U}" → small pips. */
export function manaCost(cost: string): HTMLElement {
  const syms = [...cost.matchAll(/\{([^}]+)\}/g)].map((m) => m[1]!);
  return h('span', { class: 'cost', 'aria-label': cost ? `Cost ${cost}` : 'No cost' },
    syms.map((s) => h('span', { class: `pip pip-${s.toLowerCase().replace(/[^a-z0-9]/g, '')}` }, s.replace('/P', 'ᵖ'))));
}

export function typeLine(c: CardDef): string {
  return [c.types.join(' '), c.subtypes].filter(Boolean).join(' — ');
}

export interface CardSheetContext {
  extra: readonly CardDef[];
  onSaveText?: (text: string) => void;
  actions?: { label: string; run: () => void; kind?: 'primary' | 'danger' }[];
}

export function openCardSheet(name: string, ctx: CardSheetContext): () => void {
  const def = findCard(name, ctx.extra);
  const body: HTMLElement[] = [];
  const art = artFor(name);
  if (art) {
    // The whole card from Scryfall; offline or blocked, the panel is just the text.
    const credit = h('p', { class: 'card-credit small' }, `Illustrated by ${art.artist}`);
    const img = h('img', { class: 'card-image', src: art.image, alt: name, loading: 'lazy' });
    img.addEventListener('error', () => { img.remove(); credit.remove(); });
    body.push(img, credit);
  }
  if (def && def.text) {
    body.push(
      h('p', { class: 'card-meta' }, manaCost(def.cost), ' ', typeLine(def), def.pt ? ` · ${def.pt}` : ''),
      h('p', { class: 'card-text' }, def.text),
    );
  } else {
    body.push(h('p', {}, h('span', { class: 'badge' }, 'No card text'), ' This card isn\'t in the bundled card data.'));
    if (ctx.onSaveText) {
      const ta = h('textarea', { class: 'card-text-input', rows: 4, 'aria-label': `Text for ${name}`, placeholder: 'Type the card\'s text' }) as HTMLTextAreaElement;
      ta.value = def?.text ?? '';
      body.push(ta, h('button', { onclick: () => { ctx.onSaveText!(ta.value.trim()); close(); } }, 'Save card text'));
    }
  }
  const close = openSheet(name, body, ctx.actions ?? []);
  return close;
}
