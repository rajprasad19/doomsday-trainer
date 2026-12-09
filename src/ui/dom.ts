export type Child = Node | string | number | null | undefined | false | Child[];
export type Props = Record<string, unknown>;

/**
 * Create an element. Strings become text nodes (never HTML). `on*` props that are
 * functions become event listeners; `false`/`null`/`undefined` props are skipped;
 * `true` sets an empty attribute; `value` and `checked` are set as properties.
 */
export function h(tag: string, props: Props = {}, ...children: Child[]): HTMLElement {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === false || v === null || v === undefined) continue;
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v as EventListener);
    else if (k === 'class') el.className = String(v);
    else if (k === 'value' || k === 'checked') (el as unknown as Record<string, unknown>)[k] = v;
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  append(el, children);
  return el;
}

function append(el: Element, children: Child[]): void {
  for (const c of children) {
    if (c === null || c === undefined || c === false) continue;
    if (Array.isArray(c)) append(el, c);
    else el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
}

export function clear(el: Element): void {
  el.replaceChildren();
}

/**
 * Copy to the clipboard; where the frame refuses, show a selected textarea the
 * person can copy from by hand.
 */
export async function copyText(text: string, fallbackHost: HTMLElement): Promise<void> {
  try {
    if (!navigator.clipboard) throw new Error('no clipboard');
    await navigator.clipboard.writeText(text);
    flash(fallbackHost, 'Copied');
  } catch {
    fallbackHost.querySelector('.copy-fallback-wrap')?.remove();
    const ta = h('textarea', { class: 'copy-fallback', readonly: true, rows: 6, 'aria-label': 'Text to copy' }) as HTMLTextAreaElement;
    ta.value = text;
    fallbackHost.append(h('div', { class: 'copy-fallback-wrap' }, h('p', { class: 'hint' }, 'Copying is blocked here. Select the text and copy it:'), ta));
    ta.focus();
    ta.select();
  }
}

function flash(host: HTMLElement, message: string): void {
  const note = h('span', { class: 'flash', role: 'status' }, message);
  host.append(note);
  setTimeout(() => note.remove(), 1600);
}

/** A modal sheet built into the page (the frame blocks alert/confirm/prompt). */
export function openSheet(title: string, body: Child, actions: { label: string; run: () => void; kind?: 'primary' | 'danger' }[] = []): () => void {
  const previous = document.activeElement as HTMLElement | null;
  const close = () => {
    overlay.remove();
    document.removeEventListener('keydown', onKey);
    previous?.focus?.();
  };
  const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
  const sheet = h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
    h('div', { class: 'sheet-head' }, h('h2', {}, title), h('button', { class: 'icon', 'aria-label': 'Close', onclick: close }, '✕')),
    h('div', { class: 'sheet-body' }, body),
    actions.length ? h('div', { class: 'sheet-actions' }, actions.map((a) =>
      h('button', { class: a.kind ?? '', onclick: () => { close(); a.run(); } }, a.label))) : null,
  );
  const overlay = h('div', { class: 'overlay', onclick: (e: Event) => { if (e.target === overlay) close(); } }, sheet);
  document.body.append(overlay);
  document.addEventListener('keydown', onKey);
  (sheet.querySelector('button, textarea, input') as HTMLElement | null)?.focus();
  return close;
}
