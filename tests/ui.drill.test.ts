// @vitest-environment jsdom
import { beforeEach, describe, expect, test } from 'vitest';
import type { Store } from '../src/storage';
import { boot } from '../src/ui/app';
import { all, buttonIn, freshDom, one } from './dom';

let root: HTMLElement;
let store: Store;

const $ = (sel: string) => one(root, sel);
const $$ = (sel: string) => all(root, sel);
const button = (text: string) => buttonIn(root, text);
const sheetButton = (text: string) => buttonIn(one(document.body, '.sheet'), text);
const life = () => $('.counter[data-field="life"] .value').textContent;
const libraryText = () => $('[data-zone="library"]').textContent ?? '';

const S01_PILE = ['Consider', 'Street Wraith', "Thassa's Oracle", 'Force of Will', 'Brainstorm'];

function openScenario(id: string) {
  boot(root, store);
  button('All drills').click();
  ($(`[data-scenario="${id}"] .open`) as HTMLButtonElement).click();
}

function addToPile(name: string) {
  ($(`.pool button[data-name="${name}"]`) as HTMLButtonElement).click();
}

function lockS01() {
  openScenario('s01');
  button('Resolve Doomsday').click();
  S01_PILE.forEach(addToPile);
  button('Lock in pile').click();
}

beforeEach(() => {
  ({ root, store } = freshDom());
});

describe('drill screen', () => {
  test('shows the scenario, its interaction and the zones', () => {
    openScenario('s01');
    expect($('h1').textContent).toBe('End step, untap and draw');
    expect(root.textContent).toContain('No interaction');
    for (const z of ['stack', 'battlefield', 'hand', 'graveyard', 'exile', 'library']) expect($$(`[data-zone="${z}"]`)).toHaveLength(1);
    expect(libraryText()).toContain('55 cards');
    expect(life()).toBe('20');
  });

  test('Resolve Doomsday disabled until Doomsday is on the stack', () => {
    boot(root, store);
    button('Random spot').click();
    button('Deal a random spot').click();
    expect(button('Resolve Doomsday').disabled).toBe(true);
    const doomsday = $$('[data-zone="hand"] .card').find((c) => c.textContent?.includes('Doomsday'))!;
    doomsday.click();
    sheetButton('To stack').click();
    expect($$('[data-zone="stack"] .card').map((c) => c.textContent)).toContain('Doomsday');
    expect(button('Resolve Doomsday').disabled).toBe(false);
  });

  test('counters change life, and battlefield cards tap and untap', () => {
    openScenario('s01');
    ($('.counter[data-field="life"] button[aria-label="Life minus one"]') as HTMLButtonElement).click();
    expect(life()).toBe('19');
    const island = $$('[data-zone="battlefield"] .perm').find((p) => p.textContent?.includes('Island'))!;
    buttonIn(island, 'Tap').click();
    const islandAfter = $$('[data-zone="battlefield"] .perm').find((p) => p.textContent?.includes('Island'))!;
    expect(islandAfter.classList.contains('tapped')).toBe(true);
    buttonIn(islandAfter, 'Untap');
  });

  test('acting inside a drill keeps the scroll position; changing screens scrolls to the top', () => {
    let scrolls = 0;
    window.scrollTo = () => { scrolls++; };
    openScenario('s01');
    const afterOpen = scrolls;
    expect(afterOpen).toBeGreaterThan(0);
    ($('.counter[data-field="life"] button[aria-label="Life minus one"]') as HTMLButtonElement).click();
    button('Resolve Doomsday').click();
    expect(scrolls).toBe(afterOpen);
    button('← Drills').click();
    expect(scrolls).toBe(afterOpen + 1);
  });

  test('pile builder adds, reorders, removes; Lock enabled only at the required count', () => {
    openScenario('s01');
    button('Resolve Doomsday').click();
    const lock = () => button('Lock in pile');
    expect(lock().disabled).toBe(true);
    addToPile('Brainstorm');
    addToPile('Consider');
    expect($$('.pile-slots li .slot-name').map((e) => e.textContent)).toEqual(['Brainstorm', 'Consider']);
    ($$('.pile-slots li')[1]!.querySelector('button[aria-label="Move up"]') as HTMLButtonElement).click();
    expect($$('.pile-slots li .slot-name').map((e) => e.textContent)).toEqual(['Consider', 'Brainstorm']);
    ($$('.pile-slots li')[1]!.querySelector('button[aria-label="Remove"]') as HTMLButtonElement).click();
    expect($$('.pile-slots li .slot-name').map((e) => e.textContent)).toEqual(['Consider']);
    ['Street Wraith', "Thassa's Oracle", 'Force of Will'].forEach(addToPile);
    expect(lock().disabled).toBe(true);
    addToPile('Brainstorm');
    expect(lock().disabled).toBe(false);
    // A sixth card can't be added.
    expect(($(`.pool button[data-name="Ponder"]`) as HTMLButtonElement).disabled).toBe(true);
  });

  test('a name runs out once every copy is in the pile', () => {
    openScenario('s01');
    button('Resolve Doomsday').click();
    // Turbo Meandeck plays 1 Consider and s01 uses none of it.
    addToPile('Consider');
    expect(($(`.pool button[data-name="Consider"]`) as HTMLButtonElement).disabled).toBe(true);
  });

  test('locking moves pile to library and halves life on screen', () => {
    lockS01();
    expect(life()).toBe('10');
    expect($$('[data-zone="library"] .pile li .card').map((c) => c.textContent)).toEqual(S01_PILE);
    expect(libraryText()).toContain('Your pile (you know the order)');
    expect($$('[data-zone="graveyard"] .card').map((c) => c.textContent)).toEqual(['Doomsday']);
    expect(button('Resolve Doomsday').disabled).toBe(true);
  });

  test('Draw takes the top of the pile', () => {
    lockS01();
    button('Draw').click();
    expect($$('[data-zone="hand"] .card').map((c) => c.textContent)).toEqual(['Consider']);
  });

  test('Undo after lock restores the pre-lock view', () => {
    lockS01();
    button('Undo').click();
    expect(life()).toBe('20');
    expect(libraryText()).toContain('55 cards');
    expect(button('Resolve Doomsday').disabled).toBe(false);
  });

  test('Reset returns to the start', () => {
    lockS01();
    button('Draw').click();
    button('Reset').click();
    expect(life()).toBe('20');
    expect($$('[data-zone="stack"] .card').map((c) => c.textContent)).toEqual(['Doomsday']);
  });

  test('answers hidden until lock, then shown', () => {
    openScenario('s01');
    expect($$('.answers')).toHaveLength(0);
    expect(() => button('Show answers')).toThrow();
    button('Resolve Doomsday').click();
    S01_PILE.forEach(addToPile);
    button('Lock in pile').click();
    button('Show answers').click();
    expect($$('.answers .reference')).toHaveLength(2);
    expect($('.answers').textContent).toContain('Street Wraith');
    expect($('.answers a').getAttribute('href')).toContain('ddft.wiki');
  });

  test('grade saved to store', () => {
    lockS01();
    button('Show answers').click();
    button('Got it').click();
    expect(store.grade('s01')?.grade).toBe('got');
    expect(button('Got it').getAttribute('aria-pressed')).toBe('true');
  });

  test('flag shows warning on answers and marker on home', () => {
    lockS01();
    button('Show answers').click();
    button('Flag as wrong').click();
    (root.querySelector('textarea.flag-note') as HTMLTextAreaElement).value = 'Step 3 should be Ponder';
    button('Save flag').click();
    expect(store.flag('s01')?.note).toBe('Step 3 should be Ponder');
    expect($('.flag-warning').textContent).toContain('Step 3 should be Ponder');
    button('Clear flag').click();
    expect(store.flag('s01')).toBeUndefined();
    button('Flag as wrong').click();
    button('Save flag').click();
    button('← Drills').click();
    expect($('[data-scenario="s01"]').textContent).toContain('Flagged');
  });

  test('random spots say there is no reference and show their code', () => {
    boot(root, store);
    button('Random spot').click();
    button('Deal a random spot').click();
    const code = $('h1').textContent!.replace('Random spot ', '');
    const doomsday = $$('[data-zone="hand"] .card').find((c) => c.textContent?.includes('Doomsday'))!;
    doomsday.click();
    sheetButton('To stack').click();
    button('Resolve Doomsday').click();
    const need = Number($('.pile-builder').dataset.need);
    for (let i = 0; i < need; i++) ($$('.pool button:not(:disabled)')[0] as HTMLButtonElement).click();
    button('Lock in pile').click();
    button('Show answers').click();
    expect($('.answers').textContent).toContain('No reference answer for random spots. Check it yourself.');
    expect($('.answers .code').textContent).toBe(code);
  });
});
