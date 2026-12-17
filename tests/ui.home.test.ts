// @vitest-environment jsdom
import { beforeEach, describe, expect, test } from 'vitest';
import { validateTemplate } from '../src/scenarios/build';
import { STARTER_SCENARIOS } from '../src/scenarios/starter';
import type { Store } from '../src/storage';
import { all, buttonIn, freshDom, one, type } from './dom';
import { boot } from '../src/ui/app';
import { h } from '../src/ui/dom';

let root: HTMLElement;
let store: Store;

function $$(sel: string): HTMLElement[] { return all(root, sel); }
function $(sel: string): HTMLElement { return one(root, sel); }
function button(text: string, within: ParentNode = root): HTMLButtonElement { return buttonIn(within, text); }

beforeEach(() => {
  ({ root, store } = freshDom());
});

describe('h()', () => {
  test('renders strings as text (no HTML injection)', () => {
    const el = h('div', {}, '<img src=x onerror=1>');
    expect(el.querySelector('img')).toBeNull();
    expect(el.textContent).toBe('<img src=x onerror=1>');
  });

  test('wires events and attributes', () => {
    let clicks = 0;
    const el = h('button', { class: 'a', 'aria-label': 'x', onclick: () => clicks++, disabled: false }, 'Go');
    el.click();
    expect([clicks, el.className, el.getAttribute('aria-label'), el.hasAttribute('disabled')]).toEqual([1, 'a', 'x', false]);
  });
});

describe('home', () => {
  test('home shows the next ungraded drill and progress', () => {
    store.setGrade('s01', 'got');
    boot(root, store);
    expect($('.next-drill').textContent).toContain('Oracle already in hand');
    expect(root.textContent).toContain('1 of 15 done');
    expect(root.textContent).toContain('Dimir Doomsday with Flow State');
    expect(root.textContent).toContain('How a drill works');
  });

  test('with every drill graded, the next drill is the first one marked missed', () => {
    for (const t of STARTER_SCENARIOS) store.setGrade(t.id, 'got');
    store.setGrade('s04', 'missed');
    boot(root, store);
    expect($('.next-drill').textContent).toContain('Low on life');
    expect(root.textContent).toContain('15 of 15 done');
  });

  test('Start opens that drill', () => {
    boot(root, store);
    button('Start', $('.next-drill')).click();
    expect(window.location.hash).toBe('#drill');
    expect(root.textContent).toContain('Pass the turn, untap and draw');
  });

  test('Change goes to the lists screen', () => {
    boot(root, store);
    button('Change').click();
    expect(window.location.hash).toBe('#lists');
  });

  test('old #home and #lists hashes still route', () => {
    window.location.hash = '#lists';
    boot(root, store);
    expect(root.querySelector('[data-list="default"]')).not.toBeNull();
    ({ root, store } = freshDom());
    window.location.hash = '#home';
    boot(root, store);
    expect(root.querySelector('.next-drill')).not.toBeNull();
  });
});

describe('all drills', () => {
  function openDrills() {
    boot(root, store);
    button('All drills').click();
    expect(window.location.hash).toBe('#drills');
  }

  test('All drills groups by what they teach', () => {
    openDrills();
    expect($$('.drill-group h2').map((e) => e.textContent)).toEqual(['Basics', 'Brainstorm and Flow State', 'Mana and life', 'Against interaction']);
    expect($$('.scenario-row')).toHaveLength(15);
    const group = (name: string) => $$('.drill-group').find((g) => g.querySelector('h2')!.textContent === name)!;
    expect(all(group('Basics'), '.scenario-row').map((r) => r.dataset.scenario)).toEqual(['s01', 's02']);
    expect(all(group('Brainstorm and Flow State'), '.scenario-row').map((r) => r.dataset.scenario)).toEqual(['s03', 's13', 's14']);
    expect(all(group('Mana and life'), '.scenario-row').map((r) => r.dataset.scenario)).toEqual(['s04', 's05', 's06']);
    expect(all(group('Against interaction'), '.scenario-row').map((r) => r.dataset.scenario)).toEqual(['s07', 's08', 's09', 's10', 's11', 's12', 's15']);
  });

  test('scenario needing a card the active list lacks shows unavailable', () => {
    store.saveList({ id: 'nopetal', name: 'No Petals', text: '4 Doomsday\n4 Ponder\n4 Consider\n48 Underground Sea', customCards: [] });
    store.setActiveList('nopetal');
    openDrills();
    const s04 = $('[data-scenario="s04"]');
    expect(s04.textContent).toContain('Needs');
    expect(s04.textContent).toContain('Lotus Petal');
  });

  test('Missed filter shows only missed grades', () => {
    store.setGrade('s02', 'missed');
    store.setGrade('s03', 'got');
    openDrills();
    expect($('[data-scenario="s03"]').textContent).toContain('Got it');
    button('Missed').click();
    expect($$('.scenario-row').map((r) => r.dataset.scenario)).toEqual(['s02']);
    button('All').click();
    expect($$('.scenario-row')).toHaveLength(15);
  });

  test('Flagged filter and flag marker', () => {
    store.setFlag('s05', 'hmm');
    openDrills();
    expect($('[data-scenario="s05"]').textContent).toContain('Flagged');
    button('Flagged').click();
    expect($$('.scenario-row').map((r) => r.dataset.scenario)).toEqual(['s05']);
  });

  test('opening a scenario goes to the drill screen', () => {
    openDrills();
    ($('[data-scenario="s01"] .open') as HTMLButtonElement).click();
    expect(window.location.hash).toBe('#drill');
    expect(root.textContent).toContain('Pass the turn, untap and draw');
  });

  test('imported scenario appears in the list and Copy as JSON returns valid text', async () => {
    openDrills();
    const json = JSON.stringify({ ...STARTER_SCENARIOS[0], id: 'mine1', title: 'My own spot' });
    type($('.more textarea.import'), json);
    button('Import').click();
    expect($('[data-scenario="mine1"]').textContent).toContain('My own spot');
    ($('[data-scenario="mine1"] .copy-json') as HTMLButtonElement).click();
    await new Promise((r) => setTimeout(r, 0));
    const out = $('textarea.copy-fallback') as HTMLTextAreaElement;
    expect(validateTemplate(JSON.parse(out.value)).ok).toBe(true);
  });

  test('import shows readable errors', () => {
    openDrills();
    type($('textarea.import'), '{"id": "x"}');
    button('Import').click();
    expect($('.import-errors').textContent).toContain('title: must be text');
  });

  test('Home goes back', () => {
    openDrills();
    button('Home').click();
    expect(root.querySelector('.next-drill')).not.toBeNull();
  });
});

describe('random spot', () => {
  test('dealing a random spot goes to the drill screen', () => {
    boot(root, store);
    button('Random spot').click();
    expect(window.location.hash).toBe('#spot');
    button('Deal a random spot').click();
    expect(window.location.hash).toBe('#drill');
    expect(root.textContent).toMatch(/Random spot/);
  });

  test('the turn choice: Random, Win this turn or May pass the turn', () => {
    const app = boot(root, store);
    button('Random spot').click();
    const select = $('#spot-pass') as HTMLSelectElement;
    expect([...select.options].map((o) => o.textContent)).toEqual(['Random', 'Win this turn', 'May pass the turn']);
    select.value = 'yes';
    select.dispatchEvent(new Event('change'));
    button('Deal a random spot').click();
    expect(app.drill!.history.present).toMatchObject({ step: 'main', canPass: true });
  });
});

describe('lists screen', () => {
  test('unknown card shows a suggestion and accepting it re-parses clean', () => {
    boot(root, store);
    button('Change').click();
    expect(window.location.hash).toBe('#lists');
    button('New list').click();
    type($('textarea.list-text'), '4 Doomsday\n2 Thasas Orcle\n54 Island');
    expect(root.textContent).toContain('Thasas Orcle');
    button("Did you mean Thassa's Oracle?").click();
    expect(($('textarea.list-text') as HTMLTextAreaElement).value).toContain("2 Thassa's Oracle");
    expect(root.querySelector('.unknown-card')).toBeNull();
  });

  test('saving a new list makes it the active list', () => {
    boot(root, store);
    button('Change').click();
    button('New list').click();
    type($('input.list-name'), 'Test list');
    type($('textarea.list-text'), '4 Doomsday\n56 Underground Sea');
    button('Save list').click();
    expect(store.lists().map((l) => l.name)).toContain('Test list');
    expect(store.lists().find((l) => l.id === store.activeListId())?.name).toBe('Test list');
  });

  test('unknown card text can be added and is saved with the list', () => {
    boot(root, store);
    button('Change').click();
    button('New list').click();
    type($('input.list-name'), 'Brew');
    type($('textarea.list-text'), '4 Doomsday\n4 Mystery Card\n52 Underground Sea');
    button('Add card text').click();
    type($('textarea.card-text'), 'Draw a card.');
    button('Save card text').click();
    button('Save list').click();
    const saved = store.lists().find((l) => l.name === 'Brew');
    expect(saved?.customCards).toEqual([expect.objectContaining({ name: 'Mystery Card', text: 'Draw a card.' })]);
  });

  test('parse errors show their line numbers', () => {
    boot(root, store);
    button('Change').click();
    button('New list').click();
    type($('textarea.list-text'), '4 Doomsday\nfour ponder');
    expect($('.parse-errors').textContent).toContain('Line 2');
  });

  test('default list is read-only and can be duplicated', () => {
    boot(root, store);
    button('Change').click();
    const row = $('[data-list="default"]');
    expect([...row.querySelectorAll('button')].map((b) => b.textContent)).not.toContain('Delete');
    button('Duplicate to edit', row).click();
    expect(($('textarea.list-text') as HTMLTextAreaElement).value).toContain('4 Doomsday');
  });

  test('removing a list asks in the page first', () => {
    store.saveList({ id: 'x', name: 'Throwaway', text: '4 Doomsday', customCards: [] });
    boot(root, store);
    button('Change').click();
    button('Delete', $('[data-list="x"]')).click();
    expect(store.lists().some((l) => l.id === 'x')).toBe(true);
    button('Yes, delete').click();
    expect(store.lists().some((l) => l.id === 'x')).toBe(false);
  });
});

test("the footer carries Wizards' Fan Content Policy notice", () => {
  ({ root, store } = freshDom());
  boot(root, store);
  expect($('.foot').textContent).toContain(
    'Doomsday Trainer is unofficial Fan Content permitted under the Fan Content Policy. Not approved/endorsed by Wizards. Portions of the materials used are property of Wizards of the Coast. ©Wizards of the Coast LLC.');
});

test('the footer credits Scryfall for the card images', () => {
  ({ root, store } = freshDom());
  boot(root, store);
  expect($('.foot').textContent).toContain('Card images and art from Scryfall.');
});
