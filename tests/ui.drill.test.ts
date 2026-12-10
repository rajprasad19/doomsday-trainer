// @vitest-environment jsdom
import { beforeEach, describe, expect, test } from 'vitest';
import type { Store } from '../src/storage';
import { boot } from '../src/ui/app';
import { all, buttonIn, freshDom, one } from './dom';

let root: HTMLElement;
let store: Store;

const ORACLE = "Thassa's Oracle";
const $ = (sel: string) => one(root, sel);
const $$ = (sel: string) => all(root, sel);
const button = (text: string) => buttonIn(root, text);
const banner = () => $('.banner').textContent ?? '';
const life = () => $('.counter[data-field="life"] .value').textContent;
const names = (zone: string) => $$(`[data-zone="${zone}"] .tile`).map((t) => t.dataset.name);
const tapTile = (zone: string, name: string) => {
  const t = $$(`[data-zone="${zone}"] .tile`).find((x) => x.dataset.name === name);
  if (!t) throw new Error(`no ${name} in ${zone}: ${names(zone).join(', ')}`);
  t.click();
};
const move = (label: string) => buttonIn($('.moves'), label).click();
const confirm = () => buttonIn($('.choice'), 'Confirm').click();
const option = (label: string) => buttonIn($('.choice'), label).click();

const S01_PILE = ['Consider', 'Street Wraith', ORACLE, 'Force of Will', 'Brainstorm'];

function openScenario(id: string) {
  boot(root, store);
  button('All drills').click();
  ($(`[data-scenario="${id}"] .open`) as HTMLButtonElement).click();
}
const addToPile = (name: string) => ($(`.pool button[data-name="${name}"]`) as HTMLButtonElement).click();
function lock(id: string, pile: string[]) {
  openScenario(id);
  button('Resolve Doomsday').click();
  pile.forEach(addToPile);
  button('Lock in pile').click();
}

beforeEach(() => {
  ({ root, store } = freshDom());
});

describe('playmat', () => {
  test('shows the scenario, the opponent and the zones', () => {
    openScenario('s01');
    expect($('h1').textContent).toBe('End step, untap and draw');
    expect($('.opp').textContent).toContain('No interaction');
    for (const z of ['stack', 'battlefield', 'hand', 'graveyard', 'exile', 'library']) expect($$(`[data-zone="${z}"]`)).toHaveLength(1);
    expect($('.deck .deck-count').textContent).toBe('55');
    expect(life()).toBe('20');
    expect(names('stack')).toEqual(['Doomsday']);
    expect($$('[data-zone="battlefield"] .tile.tapped')).toHaveLength(1);
    expect($('[data-zone="battlefield"] .tile.tapped').getAttribute('aria-label')).toBe('Underground Sea, tapped');
  });

  test('banner tells you to resolve Doomsday, then to start your turn', () => {
    openScenario('s01');
    expect(banner()).toBe("Goal: win with Thassa's Oracle. Resolve Doomsday and build your pile.");
    button('Resolve Doomsday').click();
    expect($('.choice').textContent).toContain('Build your pile');
    expect($$('.pool-group h4').map((e) => e.textContent)).toEqual(['Wins', 'Draw and cycle', 'Mana', 'Everything else']);
    S01_PILE.forEach(addToPile);
    button('Lock in pile').click();
    expect(life()).toBe('10');
    expect(banner()).toBe('Start your turn: untap, then draw.');
    expect($('.deck .deck-count').textContent).toBe('5');
    expect($('[data-zone="graveyard"]').textContent).toBe('Graveyard 1');
  });

  test('pile builder adds, reorders, removes; Lock enabled only at the required count', () => {
    openScenario('s01');
    button('Resolve Doomsday').click();
    const lockBtn = () => button('Lock in pile');
    expect(lockBtn().disabled).toBe(true);
    addToPile('Brainstorm');
    addToPile('Consider');
    expect($$('.pile-slots li .slot-name').map((e) => e.textContent)).toEqual(['Brainstorm', 'Consider']);
    ($$('.pile-slots li')[1]!.querySelector('button[aria-label="Move up"]') as HTMLButtonElement).click();
    expect($$('.pile-slots li .slot-name').map((e) => e.textContent)).toEqual(['Consider', 'Brainstorm']);
    ($$('.pile-slots li')[1]!.querySelector('button[aria-label="Remove"]') as HTMLButtonElement).click();
    expect($$('.pile-slots li .slot-name').map((e) => e.textContent)).toEqual(['Consider']);
    ['Street Wraith', ORACLE, 'Force of Will'].forEach(addToPile);
    expect(lockBtn().disabled).toBe(true);
    addToPile('Brainstorm');
    expect(lockBtn().disabled).toBe(false);
    expect(($('.pool button[data-name="Ponder"]') as HTMLButtonElement).disabled).toBe(true);
  });

  test('a name runs out once every copy is in the pile', () => {
    openScenario('s01');
    button('Resolve Doomsday').click();
    addToPile('Consider');
    expect(($('.pool button[data-name="Consider"]') as HTMLButtonElement).disabled).toBe(true);
  });

  test('tapping a hand card shows its main move first', () => {
    lock('s01', S01_PILE);
    button('Start my turn').click();
    expect(names('hand')).toEqual(['Consider']);
    tapTile('hand', 'Consider');
    expect($('[data-zone="hand"] .tile').classList.contains('lifted')).toBe(true);
    expect(($('.moves button.primary') as HTMLButtonElement).textContent).toBe('Cast ({U})');
    button('More moves…').click();
    expect($('.moves').textContent).toContain('To graveyard');
  });

  test('casting Consider asks the surveil choice; confirming draws', () => {
    lock('s01', S01_PILE);
    button('Start my turn').click();
    tapTile('hand', 'Consider');
    move('Cast ({U})');
    expect(names('stack')).toEqual(['Consider']);
    expect(banner()).toBe('Resolve Consider.');
    button('Resolve').click();
    expect($('.choice .prompt').textContent).toContain('Street Wraith is on top');
    confirm();
    expect(names('hand')).toEqual(['Street Wraith']);
    expect($('.deck .deck-count').textContent).toBe('3');
  });

  test('drill 1 can be won by tapping only', () => {
    lock('s01', S01_PILE);
    button('Start my turn').click();
    tapTile('hand', 'Consider');
    move('Cast ({U})');
    button('Resolve').click();
    confirm();
    tapTile('hand', 'Street Wraith');
    move('Cycle (2 life)');
    button('Resolve').click();
    tapTile('hand', ORACLE);
    move('Cast ({U}{U})');
    button('Resolve').click();
    expect(names('stack')).toEqual([`${ORACLE} trigger`]);
    expect($('.deck .devotion').textContent).toBe('devotion 2');
    button('Resolve').click();
    expect(banner()).toBe('You won.');
    button('Check').click();
    expect($('.check h2').textContent).toBe('You won');
    expect(all($$('.check .reference')[0]!, '.ref-row.match')).toHaveLength(5);
    expect($('.check a').getAttribute('href')).toContain('ddft.wiki');
  });

  test('opponent Force appears on the stack in the Force drill, and your Daze answers it', () => {
    lock('s08', ['Street Wraith', 'Edge of Autumn', ORACLE, 'Brainstorm', 'Ponder']);
    expect($('.opp').textContent).toContain('Force of Will');
    button('Start my turn').click();
    tapTile('hand', 'Street Wraith');
    move('Cycle (2 life)');
    button('Resolve').click();
    tapTile('hand', 'Edge of Autumn');
    move('Cycle (sacrifice a land)');
    move('Underground Sea');
    button('Resolve').click();
    tapTile('hand', ORACLE);
    move('Cast ({U}{U})');
    expect($('[data-zone="stack"] .tile.opp-item').dataset.name).toBe('Force of Will');
    expect(banner()).toBe(`Opponent casts Force of Will on ${ORACLE}. Respond, or Resolve.`);
    tapTile('hand', 'Daze');
    move('Cast free (return an Island)');
    move('Island (tapped)');
    expect(names('stack')).toEqual(['Daze', 'Force of Will', ORACLE]);
    button('Resolve').click();
    expect(names('stack')).toEqual([ORACLE]);
    button('Resolve').click();
    button('Resolve').click();
    expect(banner()).toBe('You won.');
  });

  test('a pending choice blocks other taps but Undo works', () => {
    lock('s01', S01_PILE);
    button('Start my turn').click();
    tapTile('hand', 'Consider');
    move('Cast ({U})');
    button('Resolve').click();
    expect($$('.choice')).toHaveLength(1);
    tapTile('battlefield', 'Island');
    expect($$('.moves')).toHaveLength(0);
    button('Undo').click();
    expect($$('.choice')).toHaveLength(0);
    expect(names('stack')).toEqual(['Consider']);
  });

  test('Undo after lock returns to the pile choice; Reset returns to the start', () => {
    lock('s01', S01_PILE);
    button('Undo').click();
    expect(life()).toBe('20');
    expect($('.choice').textContent).toContain('Build your pile');
    button('Undo').click();
    expect($$('.choice')).toHaveLength(0);
    expect(button('Resolve Doomsday')).toBeTruthy();
    lock('s01', S01_PILE);
    button('Start my turn').click();
    button('Reset').click();
    expect(life()).toBe('20');
    expect(names('stack')).toEqual(['Doomsday']);
  });

  test('More adjusts life by hand', () => {
    openScenario('s01');
    ($('.more-menu button[aria-label="Life minus one"]') as HTMLButtonElement).click();
    expect(life()).toBe('19');
  });

  test('acting inside a drill keeps the scroll position; changing screens scrolls to the top', () => {
    let scrolls = 0;
    window.scrollTo = () => { scrolls++; };
    openScenario('s01');
    const afterOpen = scrolls;
    expect(afterOpen).toBeGreaterThan(0);
    ($('.more-menu button[aria-label="Life minus one"]') as HTMLButtonElement).click();
    button('Resolve Doomsday').click();
    expect(scrolls).toBe(afterOpen);
    button('← Drills').click();
    expect(scrolls).toBe(afterOpen + 1);
  });

  test('Resolve Doomsday appears only once Doomsday is on the stack', () => {
    boot(root, store);
    button('Random spot').click();
    button('Deal a random spot').click();
    expect(() => button('Resolve Doomsday')).toThrow();
    tapTile('hand', 'Doomsday');
    button('More moves…').click();
    move('To stack');
    expect(names('stack')).toContain('Doomsday');
    expect(button('Resolve Doomsday').disabled).toBe(false);
  });
});

describe('check', () => {
  test('Check is only offered once the pile is locked', () => {
    openScenario('s01');
    expect(button('Check').disabled).toBe(true);
    expect($$('.check')).toHaveLength(0);
  });

  test('grade saved to store', () => {
    lock('s01', S01_PILE);
    button('Check').click();
    button('Got it').click();
    expect(store.grade('s01')?.grade).toBe('got');
    expect(button('Got it').getAttribute('aria-pressed')).toBe('true');
    expect(button('Next drill →')).toBeTruthy();
  });

  test('flag shows warning on answers and marker on the drills list', () => {
    lock('s01', S01_PILE);
    button('Check').click();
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
    tapTile('hand', 'Doomsday');
    button('More moves…').click();
    move('To stack');
    button('Resolve Doomsday').click();
    const need = Number($('.pile-builder').dataset.need);
    for (let i = 0; i < need; i++) ($$('.pool button:not(:disabled)')[0] as HTMLButtonElement).click();
    button('Lock in pile').click();
    button('Check').click();
    expect($('.check').textContent).toContain('No reference answer for random spots. Check it yourself.');
    expect($('.check .code').textContent).toBe(code);
  });
});
