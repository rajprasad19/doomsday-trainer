import type { Action } from '../actions';
import type { ManaColor } from '../cards/types';
import { applyAction, resetHistory, undo } from '../history';
import { INTERACTIONS } from '../interactions';
import { MANA_COLORS, type CardInstance, type GameState, type Zone } from '../state';
import { GRADES, type Grade } from '../storage';
import type { App, DrillSession } from './app';
import { openCardSheet } from './cardSheet';
import { copyText, h, openSheet } from './dom';
import { wikiFor } from './links';
import { renderPileBuilder } from './pileBuilder';

const GRADE_LABEL: Record<Grade, string> = { got: 'Got it', close: 'Close', missed: 'Missed' };
const ZONE_LABEL: Record<Zone, string> = {
  stack: 'Stack', battlefield: 'Battlefield', hand: 'Hand', graveyard: 'Graveyard', exile: 'Exile', library: 'Library',
};
// The pile is the point of the drill, so the library sits up with the stack and hand; exile goes last.
const ZONE_ORDER: Zone[] = ['stack', 'hand', 'battlefield', 'library', 'graveyard', 'exile'];
const COLLAPSE_OVER = 8;
const MOVES: { label: string; to: Zone; at?: 'top' | 'bottom' }[] = [
  { label: 'To hand', to: 'hand' },
  { label: 'To battlefield', to: 'battlefield' },
  { label: 'To stack', to: 'stack' },
  { label: 'To graveyard', to: 'graveyard' },
  { label: 'To exile', to: 'exile' },
  { label: 'Top of library', to: 'library', at: 'top' },
  { label: 'Bottom of library', to: 'library', at: 'bottom' },
];

// Screen state that lives as long as one drill session.
interface DrillUi { session?: DrillSession; building: boolean; picked: string[]; showAnswers: boolean; flagging: boolean; error?: string }
let ui: DrillUi = { building: false, picked: [], showAnswers: false, flagging: false };

export function renderDrill(root: HTMLElement, app: App): void {
  const d = app.drill!;
  if (ui.session !== d) ui = { session: d, building: false, picked: [], showAnswers: false, flagging: false };
  const s = d.history.present;
  const rerender = () => app.render();
  const act = (...actions: Action[]) => {
    try {
      for (const a of actions) d.history = applyAction(d.history, a);
      ui.error = undefined;
    } catch (e) {
      ui.error = e instanceof Error ? e.message : String(e);
    }
    rerender();
  };
  const doomsdayOnStack = s.zones.stack.some((c) => c.name === 'Doomsday');
  const canResolve = doomsdayOnStack && !s.pileLocked;
  if (!canResolve) ui.building = false;

  const cardButton = (c: CardInstance, zone: Zone) => h('button', {
    class: 'card', 'data-id': c.id,
    onclick: () => openCardSheet(c.name, {
      extra: app.extra,
      actions: [
        ...(zone === 'battlefield' ? [{ label: c.tapped ? 'Untap' : 'Tap', run: () => act({ type: 'tap', id: c.id, tapped: !c.tapped }) }] : []),
        ...MOVES.filter((m) => m.to !== zone || zone === 'library').map((m) => ({ label: m.label, run: () => act({ type: 'move', id: c.id, to: m.to, at: m.at }) })),
      ],
    }),
  }, c.name);

  const zoneBody = (zone: Zone): HTMLElement => {
    const cards = s.zones[zone];
    if (zone === 'library') {
      if (s.pileLocked) {
        return h('div', {}, h('p', { class: 'hint' }, `Your pile (you know the order) · ${cards.length} card${cards.length === 1 ? '' : 's'}, top first`),
          cards.length ? h('ol', { class: 'pile' }, cards.map((c) => h('li', {}, cardButton(c, zone)))) : h('p', { class: 'empty' }, 'Empty.'));
      }
      return h('div', {}, h('p', {}, `${cards.length} cards`),
        cards.length ? h('button', { class: 'small', onclick: () => searchLibrary(s, (c) => cardButton(c, 'library').click()) }, 'Search library') : null);
    }
    if (!cards.length) return h('p', { class: 'empty' }, 'Empty.');
    if (zone === 'battlefield') {
      return h('ul', { class: 'cards' }, cards.map((c) => h('li', { class: `perm${c.tapped ? ' tapped' : ''}` },
        cardButton(c, zone),
        h('button', { class: 'small', onclick: () => act({ type: 'tap', id: c.id, tapped: !c.tapped }) }, c.tapped ? 'Untap' : 'Tap'))));
    }
    // The stack reads top first.
    const shown = zone === 'stack' ? [...cards].reverse() : cards;
    const list = h('ul', { class: 'cards' }, shown.map((c) => h('li', {}, cardButton(c, zone))));
    // Doomsday exiles most of the deck: keep that wall of cards out of the way.
    return cards.length > COLLAPSE_OVER ? h('details', { class: 'zone-more' }, h('summary', {}, `Show all ${cards.length}`), list) : list;
  };

  const counter = (field: 'life' | 'storm', label: string, value: number) => h('div', { class: 'counter', 'data-field': field },
    h('span', { class: 'counter-label' }, label),
    h('button', { class: 'small', 'aria-label': `${label} minus one`, onclick: () => act({ type: 'counter', field, delta: -1 }) }, '−'),
    h('span', { class: 'value' }, String(value)),
    h('button', { class: 'small', 'aria-label': `${label} plus one`, onclick: () => act({ type: 'counter', field, delta: 1 }) }, '+'));

  const manaChip = (color: ManaColor) => h('div', { class: 'counter mana-chip', 'data-field': `mana-${color}` },
    h('button', { class: 'small', 'aria-label': `Remove ${color} mana`, disabled: s.mana[color] === 0, onclick: () => act({ type: 'mana', color, delta: -1 }) }, '−'),
    h('span', { class: `value pip pip-${color.toLowerCase()}` }, `${color} ${s.mana[color]}`),
    h('button', { class: 'small', 'aria-label': `Add ${color} mana`, onclick: () => act({ type: 'mana', color, delta: 1 }) }, '+'));

  const builderHost = h('section', { class: 'panel' });
  if (ui.building) {
    renderPileBuilder(builderHost, s, (ids) => {
      ui.building = false;
      ui.picked = [];
      act({ type: 'lockPile', pile: ids });
    }, ui.picked);
    builderHost.append(h('button', { onclick: () => { ui.building = false; rerender(); } }, 'Cancel'));
  }

  root.append(
    h('header', { class: 'top' },
      h('button', { class: 'back', onclick: () => app.go('drills') }, '← Drills'),
      h('h1', {}, d.title)),
    h('main', { class: 'drill' },
      h('p', { class: 'brief' }, d.brief),
      h('section', { class: 'panel opponent' },
        h('h2', {}, 'Opponent'),
        h('ul', { class: 'interactions' }, s.interaction.map((id) => h('li', {}, h('strong', {}, INTERACTIONS[id].label), ' ', h('span', { class: 'hint' }, INTERACTIONS[id].text)))),
        s.notes.length ? h('ul', { class: 'notes' }, s.notes.map((n) => h('li', {}, n))) : null),
      h('section', { class: 'panel counters' },
        counter('life', 'Life', s.life),
        counter('storm', 'Storm', s.storm),
        h('div', { class: 'mana' }, MANA_COLORS.map(manaChip),
          h('button', { class: 'small', disabled: MANA_COLORS.every((c) => s.mana[c] === 0), onclick: () => act({ type: 'emptyMana' }) }, 'Empty pool'))),
      h('div', { class: 'toolbar' },
        h('button', { onclick: () => act({ type: 'draw' }) }, 'Draw'),
        h('button', { disabled: d.history.past.length === 0, onclick: () => { d.history = undo(d.history); ui.error = undefined; rerender(); } }, 'Undo'),
        h('button', { disabled: d.history.past.length === 0, onclick: () => { d.history = resetHistory(d.history); ui.error = undefined; ui.showAnswers = false; rerender(); } }, 'Reset'),
        h('button', { class: 'primary', disabled: !canResolve || ui.building, onclick: () => { ui.building = true; rerender(); } }, 'Resolve Doomsday')),
      ui.error ? h('p', { class: 'error', role: 'alert' }, ui.error) : null,
      ui.building ? builderHost : null,
      h('div', { class: 'zones' }, ZONE_ORDER.map((z) => h('section', { class: `panel zone zone-${z}`, 'data-zone': z },
        h('h2', {}, ZONE_LABEL[z], z === 'library' ? '' : h('span', { class: 'hint small' }, ` ${s.zones[z].length}`)),
        zoneBody(z)))),
      s.pileLocked ? answers(app, d, rerender) : null,
    ),
  );
}

function searchLibrary(s: GameState, open: (c: CardInstance) => void): void {
  const groups = new Map<string, CardInstance[]>();
  for (const c of s.zones.library) groups.set(c.name, [...(groups.get(c.name) ?? []), c]);
  const names = [...groups.keys()].sort((a, b) => a.localeCompare(b));
  let close = () => {};
  const list = h('ul', { class: 'search-list' }, names.map((n) => h('li', {}, h('button', {
    onclick: () => { close(); open(groups.get(n)![0]!); },
  }, `${n} ×${groups.get(n)!.length}`))));
  close = openSheet('Search library', [h('p', { class: 'hint' }, 'Pick a card to move it. Shuffle effects aren\'t simulated.'), list]);
}

function answers(app: App, d: DrillSession, rerender: () => void): HTMLElement {
  if (!ui.showAnswers) {
    return h('section', { class: 'panel' }, h('button', { class: 'primary', onclick: () => { ui.showAnswers = true; rerender(); } }, 'Show answers'));
  }
  const { store } = app;
  const flag = d.kind === 'scenario' ? store.flag(d.key) : undefined;
  const grade = store.grade(d.key);
  const wiki = wikiFor(d.tags);

  let body: HTMLElement[];
  if (d.kind === 'spot') {
    const host = h('p', {}, 'Spot code ', h('span', { class: 'code' }, d.code ?? ''), ' ');
    host.append(h('button', { class: 'small', onclick: () => copyText(d.code ?? '', host) }, 'Copy'));
    body = [h('p', {}, 'No reference answer for random spots. Check it yourself.'), host];
  } else {
    body = [
      flag ? h('div', { class: 'flag-warning', role: 'note' }, h('strong', {}, 'You flagged this answer as wrong.'), flag.note ? ` ${flag.note}` : '') : null,
      ...d.references.map((r, i) => h('article', { class: 'reference' },
        h('h3', {}, d.references.length > 1 ? `Answer ${i + 1}` : 'Answer'),
        h('ol', { class: 'ref-pile' }, r.pile.map((n) => h('li', {}, n))),
        h('p', {}, r.why),
        h('ul', { class: 'ref-line' }, r.line.map((l) => h('li', {}, l))))),
      ...d.hidden.map((x) => h('p', { class: 'needs' }, `Another answer needs ${x.missing.join(', ')} (not in this list).`)),
      d.references.length === 0 ? h('p', { class: 'empty' }, 'Every reference answer needs cards your list doesn\'t have.') : null,
    ].filter((x): x is HTMLElement => x !== null);
  }

  const flagArea: HTMLElement | null = d.kind !== 'scenario' ? null : ui.flagging
    ? (() => {
        const note = h('textarea', { class: 'flag-note', rows: 3, 'aria-label': 'What looks wrong?', placeholder: 'What looks wrong? (optional)' }) as HTMLTextAreaElement;
        note.value = flag?.note ?? '';
        return h('div', { class: 'flag-form' }, note, h('div', { class: 'row' },
          h('button', { class: 'primary', onclick: () => { store.setFlag(d.key, note.value.trim()); ui.flagging = false; rerender(); } }, 'Save flag'),
          h('button', { onclick: () => { ui.flagging = false; rerender(); } }, 'Cancel')));
      })()
    : h('div', { class: 'row' },
        h('button', { onclick: () => { ui.flagging = true; rerender(); } }, flag ? 'Edit flag' : 'Flag as wrong'),
        flag ? h('button', { onclick: () => { store.clearFlag(d.key); rerender(); } }, 'Clear flag') : null);

  return h('section', { class: 'panel answers' },
    h('h2', {}, 'Answers'),
    body,
    h('p', { class: 'hint small' }, 'Theory: ', h('a', { href: wiki.href, target: '_blank', rel: 'noopener' }, `${wiki.label} on the Doomsday Wiki`)),
    h('h3', {}, 'How did you do?'),
    h('div', { class: 'row grades' }, GRADES.map((g) => h('button', {
      'aria-pressed': String(grade?.grade === g),
      onclick: () => { store.setGrade(d.key, g); rerender(); },
    }, GRADE_LABEL[g]))),
    flagArea,
  );
}
