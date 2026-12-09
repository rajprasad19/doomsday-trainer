import { normalizeName } from '../cards/index';
import type { CardDef } from '../cards/types';
import { parseDecklist, type DeckList } from '../decklist';
import { DEFAULT_LIST_ID } from '../defaultList';
import type { App } from './app';
import { copyText, h } from './dom';
import { footer } from './home';

interface Draft { id?: string; name: string; text: string; customCards: CardDef[] }

// Editor state survives re-renders while the page is open.
let draft: Draft | undefined;
let confirming: string | undefined;
let writingTextFor: string | undefined;

export function renderLists(root: HTMLElement, app: App): void {
  const { store } = app;
  const rerender = () => app.render();
  const activeId = store.activeListId();

  const rows = store.lists().map((l) => {
    const parsed = parseDecklist(l.text, l.customCards);
    const count = parsed.main.reduce((n, e) => n + e.count, 0);
    const isDefault = l.id === DEFAULT_LIST_ID;
    const host = h('li', { class: 'list-row', 'data-list': l.id });
    const actions = confirming === l.id
      ? [
          h('span', { class: 'confirm-text' }, `Delete "${l.name}"?`),
          h('button', { class: 'danger', onclick: () => { store.deleteList(l.id); confirming = undefined; app.setActiveList(store.activeListId()); rerender(); } }, 'Yes, delete'),
          h('button', { onclick: () => { confirming = undefined; rerender(); } }, 'Cancel'),
        ]
      : [
          l.id !== activeId ? h('button', { onclick: () => { app.setActiveList(l.id); rerender(); } }, 'Use') : null,
          isDefault
            ? h('button', { onclick: () => { draft = { name: `${l.name} (copy)`, text: l.text, customCards: [] }; rerender(); } }, 'Duplicate to edit')
            : h('button', { onclick: () => { draft = { id: l.id, name: l.name, text: l.text, customCards: [...l.customCards] }; rerender(); } }, 'Edit'),
          h('button', { onclick: () => copyText(l.text, host) }, 'Copy list'),
          isDefault ? null : h('button', { class: 'danger-text', onclick: () => { confirming = l.id; rerender(); } }, 'Delete'),
        ];
    host.append(
      h('div', { class: 'list-name' }, h('strong', {}, l.name), l.id === activeId ? h('span', { class: 'badge' }, 'Active') : null,
        h('span', { class: 'hint small' }, `${count} cards${parsed.unknown.length ? ` · ${parsed.unknown.length} without text` : ''}`)),
      h('div', { class: 'row-actions' }, actions),
    );
    return host;
  });

  root.append(
    h('header', { class: 'top' },
      h('button', { class: 'back', onclick: () => { draft = undefined; app.go('home'); } }, '← Drills'),
      h('h1', {}, 'Decklists')),
    h('main', { class: 'lists' },
      h('section', { class: 'panel' },
        h('ul', { class: 'list-rows' }, rows),
        draft ? null : h('button', { class: 'primary', onclick: () => { draft = { name: '', text: '', customCards: [] }; rerender(); } }, 'New list'),
      ),
      draft ? editor(app, draft) : null,
    ),
    footer(),
  );
}

function editor(app: App, d: Draft): HTMLElement {
  const name = h('input', { class: 'list-name', id: 'list-name', placeholder: 'e.g. My Doomsday', autocomplete: 'off',
    oninput: (e: Event) => { d.name = (e.target as HTMLInputElement).value; } }) as HTMLInputElement;
  name.value = d.name;
  const text = h('textarea', { class: 'list-text', id: 'list-text', rows: 16, spellcheck: 'false',
    placeholder: '4 Doomsday\n2 Thassa\'s Oracle\n…\n\nSideboard\n2 Flusterstorm',
    oninput: (e: Event) => { d.text = (e.target as HTMLTextAreaElement).value; refresh(); } }) as HTMLTextAreaElement;
  text.value = d.text;
  const feedback = h('div', { class: 'feedback', 'aria-live': 'polite' });

  function refresh() {
    const r = parseDecklist(d.text, d.customCards);
    const main = r.main.reduce((n, e) => n + e.count, 0);
    const side = r.side.reduce((n, e) => n + e.count, 0);
    feedback.replaceChildren(
      h('p', { class: 'hint' }, `${main} main · ${side} sideboard`),
      r.errors.length ? h('ul', { class: 'parse-errors' }, r.errors.map((e) => h('li', {}, `Line ${e.line}: "${e.text}" — ${e.message}`))) : '',
      r.warnings.length ? h('ul', { class: 'warnings' }, r.warnings.map((w) => h('li', {}, w))) : '',
      r.unknown.length ? h('div', {},
        h('p', { class: 'hint' }, 'Not in the bundled card data. These still work by name; fix a typo or add the card\'s text.'),
        h('ul', { class: 'unknowns' }, r.unknown.map((u) => unknownItem(u, r.suggestions[u]))),
      ) : '',
    );
  }

  function unknownItem(typed: string, suggestion: string | undefined): HTMLElement {
    const li = h('li', { class: 'unknown-card' }, h('strong', {}, typed));
    if (suggestion) {
      li.append(h('button', { class: 'small', onclick: () => { d.text = replaceName(d.text, typed, suggestion); text.value = d.text; refresh(); } }, `Did you mean ${suggestion}?`));
    }
    if (writingTextFor === typed) {
      const ta = h('textarea', { class: 'card-text', rows: 3, 'aria-label': `Text for ${typed}` }) as HTMLTextAreaElement;
      li.append(ta, h('button', {
        class: 'small',
        onclick: () => {
          d.customCards = [...d.customCards.filter((c) => normalizeName(c.name) !== normalizeName(typed)),
            { name: typed, cost: '', mv: 0, types: [], text: ta.value.trim(), tags: [] }];
          writingTextFor = undefined;
          refresh();
        },
      }, 'Save card text'));
    } else {
      li.append(h('button', { class: 'small', onclick: () => { writingTextFor = typed; refresh(); } }, 'Add card text'));
    }
    return li;
  }

  refresh();
  return h('section', { class: 'panel editor' },
    h('h2', {}, d.id ? 'Edit list' : 'New list'),
    h('label', { for: 'list-name', class: 'label' }, 'Name'), name,
    h('label', { for: 'list-text', class: 'label' }, 'Paste your list (MTGO, Moxfield or Arena export)'), text,
    feedback,
    h('div', { class: 'row' },
      h('button', {
        class: 'primary',
        onclick: () => {
          const saved: DeckList = { id: d.id ?? `l${Date.now().toString(36)}`, name: d.name.trim() || 'My list', text: d.text, customCards: d.customCards };
          app.store.saveList(saved);
          app.setActiveList(saved.id);
          draft = undefined;
          app.render();
        },
      }, 'Save list'),
      h('button', { onclick: () => { draft = undefined; app.render(); } }, 'Cancel'),
    ),
  );
}

/** Swap one card name for another on every line that names it, keeping counts and set codes. */
function replaceName(text: string, typed: string, canonical: string): string {
  const key = normalizeName(typed);
  return text.split(/\r?\n/).map((line) => {
    const m = /^(\s*(?:SB:\s*)?\d+x?\s+)(.+?)(\s+\([A-Za-z0-9]{2,6}\)(?:\s+\S+)?)?\s*$/i.exec(line);
    return m && normalizeName(m[2]!) === key ? `${m[1]}${canonical}${m[3] ?? ''}` : line;
  }).join('\n');
}

export function resetListsState(): void {
  draft = undefined;
  confirming = undefined;
  writingTextFor = undefined;
}
