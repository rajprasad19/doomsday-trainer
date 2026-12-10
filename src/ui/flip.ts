// FLIP: remember where each card was, redraw, then slide each moved card from its old place.

const reduced = () => typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Where every `[data-id]` element is right now. */
export function capture(root: ParentNode): Map<string, DOMRect> {
  const out = new Map<string, DOMRect>();
  for (const el of root.querySelectorAll<HTMLElement>('[data-id]')) {
    const id = el.dataset.id!;
    if (!out.has(id)) out.set(id, el.getBoundingClientRect());
  }
  return out;
}

/** Slide each `[data-id]` that moved from its old rect to its new one over `ms`. */
export function play(root: ParentNode, before: Map<string, DOMRect>, ms = 180): void {
  if (reduced()) return;
  const moved: HTMLElement[] = [];
  for (const el of root.querySelectorAll<HTMLElement>('[data-id]')) {
    const old = before.get(el.dataset.id!);
    if (!old) continue;
    const now = el.getBoundingClientRect();
    const dx = old.left - now.left;
    const dy = old.top - now.top;
    if (!dx && !dy) continue;
    el.style.transition = 'none';
    el.style.transform = `translate(${dx}px, ${dy}px)`;
    moved.push(el);
  }
  if (!moved.length || typeof requestAnimationFrame !== 'function') return;
  requestAnimationFrame(() => {
    for (const el of moved) {
      el.style.transition = `transform ${ms}ms ease`;
      el.style.transform = '';
    }
  });
}
