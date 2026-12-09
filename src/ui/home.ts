import { DEFAULT_LIST_ID, DEFAULT_LIST_NOTE, DEFAULT_LIST_SOURCE } from '../defaultList';
import { INTERACTIONS, INTERACTION_IDS } from '../interactions';
import { buildFromTemplate, validateTemplate } from '../scenarios/build';
import { seedFromCode } from '../scenarios/random';
import { STARTER_SCENARIOS } from '../scenarios/starter';
import type { ScenarioTemplate } from '../scenarios/types';
import type { InteractionId, Step } from '../state';
import type { Grade } from '../storage';
import type { App } from './app';
import { copyText, h } from './dom';
import { WIKI_LINKS } from './links';

type Filter = 'all' | 'missed' | 'flagged';
const GRADE_LABEL: Record<Grade, string> = { got: 'Got it', close: 'Close', missed: 'Missed' };

// Screen state that survives re-renders while the page is open.
const ui = { filter: 'all' as Filter, step: 'random' as Step | 'random', picked: new Set<InteractionId>(), importText: '', spotError: '' };

export function resetHomeState(): void {
  Object.assign(ui, { filter: 'all', step: 'random', picked: new Set<InteractionId>(), importText: '', spotError: '' });
}

export function renderHome(root: HTMLElement, app: App): void {
  const { store } = app;
  const rerender = () => app.render();

  // ── Active list ────────────────────────────────────────────
  const select = h('select', {
    id: 'active-list', 'aria-label': 'Active decklist',
    onchange: (e: Event) => { app.setActiveList((e.target as HTMLSelectElement).value); rerender(); },
  }, store.lists().map((l) => h('option', { value: l.id, selected: l.id === app.list.id }, l.name))) as HTMLSelectElement;
  const listPanel = h('section', { class: 'panel list-panel' },
    h('label', { for: 'active-list', class: 'label' }, 'Decklist'),
    h('div', { class: 'row' }, select, h('button', { onclick: () => app.go('lists') }, 'Manage lists')),
    app.list.id === DEFAULT_LIST_ID
      ? h('p', { class: 'hint' }, DEFAULT_LIST_NOTE, ' ', h('a', { href: DEFAULT_LIST_SOURCE, target: '_blank', rel: 'noopener' }, 'Source'))
      : null,
    app.deck.unknown.length
      ? h('p', { class: 'hint' }, `${app.deck.unknown.length} card${app.deck.unknown.length > 1 ? 's' : ''} in this list ${app.deck.unknown.length > 1 ? 'have' : 'has'} no bundled text.`)
      : null,
  );

  // ── Random spot ────────────────────────────────────────────
  const stepSelect = h('select', {
    id: 'spot-step', 'aria-label': 'Timing',
    onchange: (e: Event) => { ui.step = (e.target as HTMLSelectElement).value as Step | 'random'; },
  },
  h('option', { value: 'random', selected: ui.step === 'random' }, 'Random timing'),
  h('option', { value: 'main', selected: ui.step === 'main' }, 'Your main phase'),
  h('option', { value: 'oppEnd', selected: ui.step === 'oppEnd' }, "Opponent's end step"));
  const chips = INTERACTION_IDS.filter((id) => id !== 'none').map((id) => {
    const on = ui.picked.has(id);
    return h('button', {
      class: `chip${on ? ' on' : ''}`, 'aria-pressed': String(on), title: INTERACTIONS[id].text,
      onclick: () => { if (on) ui.picked.delete(id); else ui.picked.add(id); rerender(); },
    }, INTERACTIONS[id].label);
  });
  const codeInput = h('input', { id: 'spot-code', class: 'code', placeholder: 'e.g. 3k9x2a', autocomplete: 'off', 'aria-label': 'Spot code' }) as HTMLInputElement;
  const deal = (seed: number) => {
    const err = app.startSpot(seed, { step: ui.step, interaction: ui.picked.size ? [...ui.picked] : 'random' });
    ui.spotError = err ?? '';
    if (err) rerender();
  };
  const spotPanel = h('section', { class: 'panel spot-panel' },
    h('h2', {}, 'Random spot'),
    h('p', { class: 'hint' }, 'A hand dealt from your list with Doomsday and the mana to cast it. You check these yourself.'),
    h('div', { class: 'row' }, stepSelect),
    h('div', { class: 'chips', role: 'group', 'aria-label': 'Opponent interaction (none picked = random)' }, chips),
    h('p', { class: 'hint small' }, ui.picked.size ? 'Opponent has the interaction you picked.' : 'No interaction picked: it will be random.'),
    h('div', { class: 'row' },
      h('button', { class: 'primary', onclick: () => deal(randomSeed()) }, 'Deal a random spot'),
    ),
    h('div', { class: 'row' }, codeInput, h('button', {
      onclick: () => {
        const seed = seedFromCode(codeInput.value);
        if (seed === undefined) { ui.spotError = 'That code isn\'t valid: codes are 1 to 7 letters and digits.'; rerender(); return; }
        deal(seed);
      },
    }, 'Replay code')),
    ui.spotError ? h('p', { class: 'error', role: 'alert' }, ui.spotError) : null,
  );

  // ── Drills ─────────────────────────────────────────────────
  const custom = store.customScenarios();
  const all: { t: ScenarioTemplate; custom: boolean }[] = [
    ...STARTER_SCENARIOS.map((t) => ({ t, custom: false })),
    ...custom.map((t) => ({ t, custom: true })),
  ];
  const visible = all.filter(({ t }) =>
    ui.filter === 'all' ? true : ui.filter === 'missed' ? store.grade(t.id)?.grade === 'missed' : Boolean(store.flag(t.id)));
  const filterChips = (['all', 'missed', 'flagged'] as Filter[]).map((f) =>
    h('button', { class: `chip${ui.filter === f ? ' on' : ''}`, 'aria-pressed': String(ui.filter === f), onclick: () => { ui.filter = f; rerender(); } },
      f === 'all' ? 'All' : f === 'missed' ? 'Missed' : 'Flagged'));

  const rows = visible.map(({ t, custom: isCustom }) => scenarioRow(app, t, isCustom));
  const drills = h('section', { class: 'drills' },
    h('div', { class: 'drills-head' }, h('h2', {}, 'Drills'), h('div', { class: 'chips', role: 'group', 'aria-label': 'Filter drills' }, filterChips)),
    rows.length ? h('ol', { class: 'scenario-list' }, rows)
      : h('p', { class: 'empty' }, ui.filter === 'missed' ? 'Nothing marked missed yet.' : 'No flagged drills.'),
  );

  // ── Import ─────────────────────────────────────────────────
  const importArea = h('textarea', { class: 'import', rows: 5, 'aria-label': 'Scenario JSON', placeholder: '{ "id": "my-spot", "title": … }',
    oninput: (e: Event) => { ui.importText = (e.target as HTMLTextAreaElement).value; } }) as HTMLTextAreaElement;
  importArea.value = ui.importText;
  const importErrors = h('ul', { class: 'import-errors' });
  const importPanel = h('details', { class: 'panel import-panel' },
    h('summary', {}, 'Import a scenario (JSON)'),
    h('p', { class: 'hint' }, 'Paste a scenario someone shared, or one you wrote. "Copy as JSON" on any drill gives you a template to start from.'),
    importArea,
    h('button', {
      onclick: () => {
        let parsed: unknown;
        try { parsed = JSON.parse(importArea.value); } catch { show(['That isn\'t valid JSON.']); return; }
        const v = validateTemplate(parsed, app.extra);
        if (!v.ok) { show(v.errors); return; }
        if (STARTER_SCENARIOS.some((s) => s.id === v.template.id)) { show([`id: "${v.template.id}" is used by a starter drill`]); return; }
        store.saveCustomScenario(v.template);
        ui.importText = '';
        rerender();
      },
    }, 'Import'),
    importErrors,
  );
  function show(errors: string[]) {
    importPanel.setAttribute('open', '');
    importErrors.replaceChildren(...errors.map((e) => h('li', {}, e)));
  }

  root.append(
    h('header', { class: 'top' }, h('h1', {}, 'Doomsday Trainer'), h('p', { class: 'lede' }, 'Build the five-card pile. Play it out. Check it.')),
    h('main', { class: 'home' }, h('div', { class: 'side' }, listPanel, spotPanel), h('div', { class: 'maincol' }, drills, importPanel)),
    footer(),
  );
}

function scenarioRow(app: App, t: ScenarioTemplate, isCustom: boolean): HTMLElement {
  const built = buildFromTemplate(t, app.deck);
  const grade = app.store.grade(t.id);
  const flag = app.store.flag(t.id);
  const needs = built.ok ? '' : summarize(built.missing);
  const host = h('li', { class: `scenario-row${built.ok ? '' : ' unavailable'}`, 'data-scenario': t.id },
    h('button', { class: 'open', disabled: !built.ok, onclick: () => app.startScenario(t) },
      h('span', { class: 'title' }, t.title),
      h('span', { class: 'dots', 'aria-label': `Difficulty ${t.difficulty} of 3` }, '●'.repeat(t.difficulty) + '○'.repeat(3 - t.difficulty)),
    ),
    h('div', { class: 'meta' },
      t.tags.map((tag) => h('span', { class: 'tag' }, tag)),
      grade ? h('span', { class: `badge grade-${grade.grade}` }, GRADE_LABEL[grade.grade]) : null,
      flag ? h('span', { class: 'badge flagged', title: flag.note }, 'Flagged') : null,
      built.ok && built.hidden.length ? h('span', { class: 'hint small' }, `${built.hidden.length} answer${built.hidden.length > 1 ? 's' : ''} need cards you don't run`) : null,
      needs ? h('span', { class: 'needs' }, `Needs ${needs} (not in this list)`) : null,
    ),
    h('div', { class: 'row-actions' },
      h('button', { class: 'small copy-json', onclick: () => copyText(JSON.stringify(t, null, 2), host) }, 'Copy as JSON'),
      isCustom ? h('button', { class: 'small', onclick: () => { app.store.deleteCustomScenario(t.id); app.render(); } }, 'Remove') : null,
    ),
  );
  return host;
}

/** ["Lotus Petal", "Lotus Petal", "Island"] → "2 Lotus Petal, 1 Island". */
function summarize(names: string[]): string {
  const counts = new Map<string, number>();
  for (const n of names) counts.set(n, (counts.get(n) ?? 0) + 1);
  return [...counts].map(([n, c]) => `${c} ${n}`).join(', ');
}

function randomSeed(): number {
  try {
    return crypto.getRandomValues(new Uint32Array(1))[0]!;
  } catch {
    return Math.floor(Math.random() * 0xffffffff);
  }
}

export function footer(): HTMLElement {
  return h('footer', { class: 'foot' },
    h('p', {}, 'Learn the ideas behind the piles on the Doomsday Wiki: ',
      WIKI_LINKS.map((l, i) => [i ? ' · ' : '', h('a', { href: l.href, target: '_blank', rel: 'noopener' }, l.label)])),
    h('p', { class: 'small' }, 'Drills and explanations here are original. Card text is hand-checked against Oracle wording and may lag new errata. Magic: The Gathering is © Wizards of the Coast; this is unofficial fan content.'),
  );
}
