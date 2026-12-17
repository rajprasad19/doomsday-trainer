import { canPassTurn, type Action } from '../actions';
import { findCard } from '../cards/index';
import type { ManaColor } from '../cards/types';
import { anywayMoves, coach, mainMoves, type CoachButton, type Move } from '../engine/coach';
import { devotionToBlue, landColors } from '../engine/cost';
import { hasSubtype, isBlue, isLand } from '../engine/play';
import { applyAction, resetHistory, undo } from '../history';
import { INTERACTIONS } from '../interactions';
import { findInstance, MANA_COLORS, type CardInstance, type GameState, type InteractionId, type Zone } from '../state';
import type { App, DrillSession } from './app';
import { openCardSheet } from './cardSheet';
import { checkView } from './checkView';
import { h, openSheet } from './dom';
import { renderPileBuilder } from './pileBuilder';
import { tile } from './tile';

const ORACLE = "Thassa's Oracle";
const ZONE_MOVES: { label: string; to: Zone; at?: 'top' | 'bottom' }[] = [
  { label: 'To hand', to: 'hand' },
  { label: 'To battlefield', to: 'battlefield' },
  { label: 'To stack', to: 'stack' },
  { label: 'To graveyard', to: 'graveyard' },
  { label: 'To exile', to: 'exile' },
  { label: 'Top of library', to: 'library', at: 'top' },
  { label: 'Bottom of library', to: 'library', at: 'bottom' },
];

// Screen state that lives as long as one drill session.
interface DrillUi {
  session?: DrillSession;
  /** The card lifted off the table, whose moves are showing. */
  lifted?: string;
  /** Index of a move in the lifted card's list that is asking for its colour, land or card. */
  asking?: number;
  moreMoves: boolean;
  /** The pending choice's picks so far, in tap order. */
  picks: string[];
  pilePicked: string[];
  checking: boolean;
  flagging: boolean;
  error?: string;
}
let ui: DrillUi = fresh();
function fresh(session?: DrillSession): DrillUi {
  return { session, moreMoves: false, picks: [], pilePicked: [], checking: false, flagging: false };
}

export function renderDrill(root: HTMLElement, app: App): void {
  const d = app.drill!;
  if (ui.session !== d) ui = fresh(d);
  const s = d.history.present;
  const extra = app.extra;
  const rerender = () => app.render();

  /** Apply actions through the history; an engine refusal shows as an error. */
  const act = (...actions: Action[]) => {
    try {
      for (const a of actions) d.history = applyAction(d.history, a, extra);
      ui.error = undefined;
    } catch (e) {
      ui.error = e instanceof Error ? e.message : String(e);
    }
    ui.lifted = undefined;
    ui.asking = undefined;
    ui.moreMoves = false;
    ui.picks = [];
    rerender();
  };
  /** The one way a card's move is played: tap sheet today, a drag later. */
  const playMove = (move: Move) => act(move.action);
  const lift = (id: string) => {
    if (s.pending || s.outcome) return;
    ui.lifted = ui.lifted === id ? undefined : id;
    ui.asking = undefined;
    ui.moreMoves = false;
    rerender();
  };
  const tileFor = (c: CardInstance) => tile(c, { extra, lifted: ui.lifted === c.id, onTap: () => lift(c.id) });

  if (ui.checking) {
    root.append(header(app, d), h('main', { class: 'drill' }, checkView(app, d, ui, rerender, () => { ui.checking = false; rerender(); })));
    return;
  }

  const banner = coach(s, extra);
  const coachButton = (b: CoachButton) => h('button', {
    class: 'primary coach-btn',
    onclick: () => {
      if (b.kind === 'check') { ui.checking = true; rerender(); }
      else if (b.kind === 'startTurn') act({ type: 'startTurn' });
      else if (b.kind === 'passTurn') act({ type: 'passTurn' });
      else act({ type: 'resolveTop' });
    },
  }, b.label);

  const oracleSeen = [...s.zones.hand, ...s.zones.stack, ...s.zones.battlefield].some((c) => c.name === ORACLE);
  const lib = s.zones.library;
  const piles = (z: 'graveyard' | 'exile', label: string) => h('button', {
    class: 'pile-btn', 'data-zone': z,
    onclick: () => zoneSheet(label, s.zones[z], tileFor),
  }, `${label} ${s.zones[z].length}`);

  root.append(
    header(app, d),
    h('main', { class: 'drill mat' },
      h('section', { class: 'banner', role: 'status' }, h('p', { class: 'banner-text' }, banner.text)),
      ui.error ? h('p', { class: 'error', role: 'alert' }, ui.error) : null,
      oppArea(s),
      h('section', { class: 'zone stack-zone', 'data-zone': 'stack' },
        s.zones.stack.length ? [...s.zones.stack].reverse().map(tileFor) : h('p', { class: 'empty' }, 'Stack empty')),
      h('div', { class: 'table-row' },
        h('section', { class: 'zone', 'data-zone': 'battlefield' }, s.zones.battlefield.map(tileFor)),
        h('button', {
          class: 'deck', 'data-zone': 'library', 'aria-label': `Library, ${lib.length} cards`,
          onclick: () => (s.pileLocked ? zoneSheet('Your pile, top first', lib, tileFor) : searchLibrary(s, (c) => lift(c.id))),
        },
        h('span', { class: 'deck-count' }, String(lib.length)),
        h('span', { class: 'deck-label' }, s.pileLocked ? 'pile' : 'library'),
        oracleSeen ? h('span', { class: 'devotion' }, `devotion ${devotionToBlue(s, extra)}`) : null),
      ),
      h('div', { class: 'piles' }, piles('graveyard', 'Graveyard'), piles('exile', 'Exile')),
      h('div', { class: 'stats' },
        h('span', { class: 'counter', 'data-field': 'life' }, 'Life ', h('span', { class: 'value' }, String(s.life))),
        h('span', { class: 'counter', 'data-field': 'storm' }, 'Storm ', h('span', { class: 'value' }, String(s.storm))),
        MANA_COLORS.filter((c) => s.mana[c] > 0).map((c) => h('span', { class: `pool-chip pip-${c.toLowerCase()}`, 'data-field': `mana-${c}` }, `${c} ${s.mana[c]}`)),
      ),
      h('section', { class: 'zone hand', 'data-zone': 'hand' },
        s.zones.hand.length ? s.zones.hand.map(tileFor) : h('p', { class: 'empty' }, 'Hand empty')),
      h('div', { class: 'bar' },
        h('button', { class: 'undo', disabled: d.history.past.length === 0, onclick: () => { d.history = undo(d.history); ui = { ...fresh(d), pilePicked: ui.pilePicked }; rerender(); } }, 'Undo'),
        banner.button ? coachButton(banner.button)
          : s.pileLocked && !s.pending ? h('button', { class: 'coach-btn check-btn', onclick: () => { ui.checking = true; rerender(); } }, 'Check')
          : null,
        moreMenu(s, d, act, () => { d.history = resetHistory(d.history); ui = fresh(d); rerender(); }, () => { ui.checking = true; rerender(); }),
      ),
      s.pending ? choiceSheet(s, app, act) : null,
      ui.lifted && !s.pending ? movesSheet(s, ui.lifted, app, act, playMove, rerender) : null,
    ),
  );
}

function header(app: App, d: DrillSession): HTMLElement {
  return h('header', { class: 'top screen-top' },
    h('button', { class: 'back small', onclick: () => app.go('drills') }, '← Drills'),
    h('h1', {}, d.title));
}

function oppArea(s: GameState): HTMLElement {
  const chips = s.oppHand.length
    ? s.oppHand.map((i) => h('span', { class: 'opp-chip', title: INTERACTIONS[i].text }, h('strong', {}, INTERACTIONS[i].label), ' ', h('span', { class: 'hint small' }, INTERACTIONS[i].text)))
    : [h('span', { class: 'opp-chip none' }, h('strong', {}, s.interaction.includes('none') || !s.interaction.length ? INTERACTIONS.none.label : 'Their hand is empty'))];
  const last = s.log[s.log.length - 1];
  return h('section', { class: 'opp' }, h('div', { class: 'opp-hand' }, chips), last ? h('p', { class: 'log-line' }, last) : null);
}

function moreMenu(s: GameState, d: DrillSession, act: (...a: Action[]) => void, reset: () => void, check: () => void): HTMLElement {
  const step = (field: 'life' | 'storm', label: string) => h('div', { class: 'counter-adjust', 'data-field': field },
    h('span', {}, label),
    h('button', { class: 'small', 'aria-label': `${label} minus one`, onclick: () => act({ type: 'counter', field, delta: -1 }) }, '−'),
    h('button', { class: 'small', 'aria-label': `${label} plus one`, onclick: () => act({ type: 'counter', field, delta: 1 }) }, '+'));
  return h('details', { class: 'more-menu' },
    h('summary', {}, 'More'),
    h('div', { class: 'more-body' },
      h('p', { class: 'brief' }, d.brief),
      s.notes.length ? h('ul', { class: 'notes' }, s.notes.map((n) => h('li', {}, n))) : null,
      h('div', { class: 'row' },
        h('button', { disabled: !s.pileLocked, onclick: check }, 'Check'),
        h('button', { onclick: () => act({ type: 'draw' }) }, 'Draw'),
        h('button', { disabled: d.history.past.length === 0, onclick: reset }, 'Reset')),
      canPassTurn(s) ? h('div', { class: 'row' }, h('button', { class: 'pass-btn', onclick: () => act({ type: 'passTurn' }) }, 'Pass the turn')) : null,
      step('life', 'Life'), step('storm', 'Storm'),
      h('div', { class: 'row add-mana' }, h('span', {}, 'Add mana'),
        MANA_COLORS.map((c) => h('button', { class: `small pip-${c.toLowerCase()}`, 'aria-label': `Add ${c} mana`, onclick: () => act({ type: 'mana', color: c, delta: 1 }) }, c)),
        h('button', { class: 'small', onclick: () => act({ type: 'emptyMana' }) }, 'Empty pool')),
      s.log.length ? h('details', { class: 'log' }, h('summary', {}, 'What happened'), h('ol', {}, s.log.map((l) => h('li', {}, l)))) : null,
    ));
}

/** The lifted card's moves: main moves first, then everything v1 could do with it. */
function movesSheet(s: GameState, id: string, app: App, act: (...a: Action[]) => void, playMove: (m: Move) => void, rerender: () => void): HTMLElement | null {
  const found = findInstance(s, id);
  if (!found) return null;
  const { card, zone } = found;
  const extra = app.extra;
  const top = s.zones.stack[s.zones.stack.length - 1];
  const moves: Move[] = zone === 'stack'
    ? (top?.id === id ? [{ label: 'Resolve', action: { type: 'resolveTop' }, primary: true }] : [])
    : mainMoves(s, id, extra);
  const anyway = zone === 'stack' ? [] : anywayMoves(s, id, extra);

  const asking = ui.asking !== undefined ? moves[ui.asking] : undefined;
  let body: (HTMLElement | null)[];
  if (asking) {
    body = [h('p', { class: 'hint' }, askPrompt(asking)), h('div', { class: 'ask-options' }, askOptions(s, card, asking, app).map(([label, patch]) =>
      h('button', { onclick: () => playMove({ ...asking, action: { ...asking.action, ...patch } as Action }) }, label)))];
  } else {
    body = moves.map((m, i) => h('div', { class: 'move' },
      h('button', {
        class: m.primary ? 'primary big' : '',
        onclick: () => { if (m.needs) { ui.asking = i; rerender(); } else playMove(m); },
      }, m.label),
      m.warn ? h('p', { class: 'warn small' }, m.warn) : null));
    if (!moves.length) {
      body.push(h('p', { class: 'hint' }, zone === 'stack' ? 'Only the top of the stack can resolve.'
        : anyway[0] ? `Can't cast it now: ${anyway[0].warn}` : 'No game move for this card right now.'));
    }
    const zoneMoves = card.kind ? [] : [
      ...anyway.map((m) => h('button', { title: m.warn ?? '', onclick: () => playMove(m) }, m.label)),
      ...(zone === 'battlefield' ? [h('button', { onclick: () => act({ type: 'tap', id, tapped: !card.tapped }) }, card.tapped ? 'Untap' : 'Tap (no mana)')] : []),
      ...ZONE_MOVES.filter((m) => m.to !== zone || zone === 'library').map((m) => h('button', { onclick: () => act({ type: 'move', id, to: m.to, at: m.at }) }, m.label)),
    ];
    body.push(
      ui.moreMoves
        ? h('div', { class: 'more-moves' }, zoneMoves)
        : h('button', { class: 'small', onclick: () => { ui.moreMoves = true; rerender(); } }, 'More moves…'),
      h('button', { class: 'small', onclick: () => openCardSheet(card.name, { extra }) }, 'Card text'),
    );
  }
  return h('section', { class: 'sheet-inline moves', role: 'dialog', 'aria-label': `${card.name}: moves` },
    h('div', { class: 'sheet-head' }, h('h2', {}, card.name),
      h('button', { class: 'icon', 'aria-label': 'Close', onclick: () => { ui.lifted = undefined; ui.asking = undefined; rerender(); } }, '✕')),
    body);
}

function askPrompt(m: Move): string {
  if (m.needs === 'color') return 'Which colour?';
  if (m.needs === 'exile') return 'Exile which blue card?';
  return m.action.type === 'cast' ? 'Return which Island?' : 'Sacrifice which land?';
}

/** The answers a move's `needs` can take, each with the part of the action it fills in. */
function askOptions(s: GameState, card: CardInstance, m: Move, app: App): [string, Partial<Action>][] {
  const extra = app.extra;
  if (m.needs === 'color') return landColors(card.name, extra).filter((c) => c !== 'C').map((c: ManaColor) => [c, { color: c }]);
  if (m.needs === 'exile') {
    return s.zones.hand.filter((c) => c.id !== card.id && isBlue(findCard(c.name, extra))).map((c) => [c.name, { exileId: c.id }]);
  }
  const lands = s.zones.battlefield.filter((c) => isLand(findCard(c.name, extra)));
  if (m.action.type === 'cast') return lands.filter((c) => hasSubtype(findCard(c.name, extra), 'Island')).map((c) => [label(c), { returnId: c.id }]);
  return lands.map((c) => [label(c), { sacId: c.id }]);
}
const label = (c: CardInstance) => `${c.name}${c.tapped ? ' (tapped)' : ''}`;

/** A pending choice: it can't be dismissed, only answered (or undone). */
function choiceSheet(s: GameState, app: App, act: (...a: Action[]) => void): HTMLElement {
  const p = s.pending!;
  const rerender = () => app.render();
  if (p.kind === 'pile') {
    const host = h('div', {});
    renderPileBuilder(host, s, (ids) => { ui.pilePicked = []; act({ type: 'choose', picks: ids }); }, ui.pilePicked, app.extra);
    return h('section', { class: 'sheet-inline choice', role: 'dialog', 'aria-label': 'Build your pile' }, host);
  }
  if (p.kind === 'yesno') {
    return h('section', { class: 'sheet-inline choice', role: 'dialog', 'aria-label': p.prompt },
      h('p', { class: 'prompt' }, p.prompt),
      h('div', { class: 'row' },
        h('button', { class: 'primary', onclick: () => act({ type: 'choose', picks: ['yes'] }) }, 'Pay {1}'),
        h('button', { onclick: () => act({ type: 'choose', picks: ['no'] }) }, "Don't pay")));
  }
  const ordered = p.kind === 'order' || p.kind === 'scry';
  const options = p.options.map((opt) => {
    const at = ui.picks.indexOf(opt);
    return h('button', {
      class: `option${at >= 0 ? ' on' : ''}`, 'data-opt': opt, 'aria-pressed': String(at >= 0),
      onclick: () => {
        if (at >= 0) ui.picks.splice(at, 1);
        else if (opt === 'shuffle') ui.picks = ['shuffle'];
        else {
          ui.picks = ui.picks.filter((x) => x !== 'shuffle');
          if (p.max === 1) ui.picks = [];
          ui.picks.push(opt);
        }
        rerender();
      },
    }, ordered && at >= 0 && opt !== 'shuffle' ? h('span', { class: 'order-num' }, String(at + 1)) : null, optionLabel(s, opt));
  });
  const n = ui.picks.length;
  return h('section', { class: 'sheet-inline choice', role: 'dialog', 'aria-label': p.prompt },
    h('p', { class: 'prompt' }, p.prompt),
    h('div', { class: 'options' }, options),
    h('div', { class: 'row' },
      h('button', { class: 'primary', disabled: n < p.min || n > p.max, onclick: () => act({ type: 'choose', picks: [...ui.picks] }) }, 'Confirm')));
}

function optionLabel(s: GameState, opt: string): string {
  if (opt === 'shuffle') return 'Shuffle instead';
  const found = findInstance(s, opt);
  if (found) return found.card.name;
  if (opt in INTERACTIONS) return INTERACTIONS[opt as InteractionId].label;
  return opt;
}

/** A zone's cards in a sheet; tapping one lifts it. */
function zoneSheet(title: string, cards: CardInstance[], tileFor: (c: CardInstance) => HTMLElement): void {
  let close = () => {};
  const tiles = cards.map((c) => {
    const t = tileFor(c);
    t.addEventListener('click', () => close());
    return t;
  });
  close = openSheet(title, cards.length ? h('div', { class: 'fan' }, tiles) : h('p', { class: 'empty' }, 'Empty.'));
}

function searchLibrary(s: GameState, open: (c: CardInstance) => void): void {
  const groups = new Map<string, CardInstance[]>();
  for (const c of s.zones.library) groups.set(c.name, [...(groups.get(c.name) ?? []), c]);
  const names = [...groups.keys()].sort((a, b) => a.localeCompare(b));
  let close = () => {};
  const list = h('ul', { class: 'search-list' }, names.map((n) => h('li', {}, h('button', {
    onclick: () => { close(); open(groups.get(n)![0]!); },
  }, `${n} ×${groups.get(n)!.length}`))));
  close = openSheet('Search library', [h('p', { class: 'hint' }, 'Pick a card to move it by hand.'), list]);
}
