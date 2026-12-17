import { buildFromTemplate, validateTemplate } from '../scenarios/build';
import { STARTER_SCENARIOS } from '../scenarios/starter';
import type { ScenarioTemplate } from '../scenarios/types';
import type { Grade } from '../storage';
import type { App } from './app';
import { copyText, h } from './dom';
import { footer, screenHeader } from './home';
import { INTERACTION_TAGS } from './links';

type Filter = 'all' | 'missed' | 'flagged';
const GRADE_LABEL: Record<Grade, string> = { got: 'Got it', close: 'Close', missed: 'Missed' };

const ui = { filter: 'all' as Filter, importText: '' };

export function resetDrillsState(): void {
  Object.assign(ui, { filter: 'all', importText: '' });
}

const GROUPS: { name: string; test: (tags: readonly string[]) => boolean }[] = [
  { name: 'Basics', test: (t) => t.includes('basics') || (t.includes('pass the turn') && !t.some((x) => INTERACTION_TAGS.includes(x))) },
  { name: 'Brainstorm and Flow State', test: (t) => t.includes('brainstorm') || t.includes('flow state') },
  { name: 'Mana and life', test: (t) => ['life', 'lotus petal', 'LED'].some((x) => t.includes(x)) },
  { name: 'Against interaction', test: (t) => t.some((x) => INTERACTION_TAGS.includes(x)) },
];

/**
 * Which group a drill is listed under: "Against interaction" if it has any, whatever else it
 * teaches; otherwise the first group that matches, else "Your drills".
 */
export function groupOf(t: ScenarioTemplate): string {
  const against = GROUPS.find((g) => g.name === 'Against interaction')!;
  if (against.test(t.tags)) return against.name;
  return GROUPS.find((g) => g.test(t.tags))?.name ?? 'Your drills';
}

export function renderDrills(root: HTMLElement, app: App): void {
  const { store } = app;
  const rerender = () => app.render();
  const all: { t: ScenarioTemplate; custom: boolean }[] = [
    ...STARTER_SCENARIOS.map((t) => ({ t, custom: false })),
    ...store.customScenarios().map((t) => ({ t, custom: true })),
  ];
  const visible = all.filter(({ t }) =>
    ui.filter === 'all' ? true : ui.filter === 'missed' ? store.grade(t.id)?.grade === 'missed' : Boolean(store.flag(t.id)));
  const filterChips = (['all', 'missed', 'flagged'] as Filter[]).map((f) =>
    h('button', { class: `chip${ui.filter === f ? ' on' : ''}`, 'aria-pressed': String(ui.filter === f), onclick: () => { ui.filter = f; rerender(); } },
      f === 'all' ? 'All' : f === 'missed' ? 'Missed' : 'Flagged'));

  const names = [...GROUPS.map((g) => g.name), 'Your drills'];
  const groups = names.map((name) => {
    const rows = visible.filter(({ t }) => groupOf(t) === name).map(({ t, custom }) => scenarioRow(app, t, custom));
    return rows.length ? h('section', { class: 'drill-group' }, h('h2', {}, name), h('ol', { class: 'scenario-list' }, rows)) : null;
  }).filter(Boolean);

  root.append(
    screenHeader(app, 'All drills'),
    h('main', { class: 'drills' },
      h('div', { class: 'chips', role: 'group', 'aria-label': 'Filter drills' }, filterChips),
      groups.length ? groups : h('p', { class: 'empty' }, ui.filter === 'missed' ? 'Nothing marked missed yet.' : 'No flagged drills.'),
      importPanel(app),
    ),
    footer(),
  );
}

function importPanel(app: App): HTMLElement {
  const importArea = h('textarea', { class: 'import', rows: 5, 'aria-label': 'Scenario JSON', placeholder: '{ "id": "my-spot", "title": … }',
    oninput: (e: Event) => { ui.importText = (e.target as HTMLTextAreaElement).value; } }) as HTMLTextAreaElement;
  importArea.value = ui.importText;
  const importErrors = h('ul', { class: 'import-errors' });
  const panel = h('details', { class: 'panel more' },
    h('summary', {}, 'More: import a drill'),
    h('p', { class: 'hint' }, 'Paste a drill someone shared, or one you wrote. "Copy as JSON" under any drill\'s More gives you a template to start from.'),
    importArea,
    h('button', {
      onclick: () => {
        let parsed: unknown;
        try { parsed = JSON.parse(importArea.value); } catch { show(['That isn\'t valid JSON.']); return; }
        const v = validateTemplate(parsed, app.extra);
        if (!v.ok) { show(v.errors); return; }
        if (STARTER_SCENARIOS.some((s) => s.id === v.template.id)) { show([`id: "${v.template.id}" is used by a starter drill`]); return; }
        app.store.saveCustomScenario(v.template);
        ui.importText = '';
        app.render();
      },
    }, 'Import'),
    importErrors,
  );
  function show(errors: string[]) {
    panel.setAttribute('open', '');
    importErrors.replaceChildren(...errors.map((e) => h('li', {}, e)));
  }
  return panel;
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
      grade ? h('span', { class: `badge grade-${grade.grade}` }, GRADE_LABEL[grade.grade]) : null,
      flag ? h('span', { class: 'badge flagged', title: flag.note }, 'Flagged') : null,
      built.ok && built.hidden.length ? h('span', { class: 'hint small' }, `${built.hidden.length} answer${built.hidden.length > 1 ? 's' : ''} need cards you don't run`) : null,
      needs ? h('span', { class: 'needs' }, `Needs ${needs} (not in this list)`) : null,
    ),
    h('details', { class: 'row-more' },
      h('summary', {}, 'More'),
      h('div', { class: 'row-actions' },
        t.tags.map((tag) => h('span', { class: 'tag' }, tag)),
        h('button', { class: 'small copy-json', onclick: () => copyText(JSON.stringify(t, null, 2), host) }, 'Copy as JSON'),
        isCustom ? h('button', { class: 'small', onclick: () => { app.store.deleteCustomScenario(t.id); app.render(); } }, 'Remove') : null,
      ),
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
