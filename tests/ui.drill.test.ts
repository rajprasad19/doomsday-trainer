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
    expect($('h1').textContent).toBe('Pass the turn, untap and draw');
    expect($('.opp').textContent).toContain('No interaction');
    for (const z of ['stack', 'battlefield', 'hand', 'graveyard', 'exile', 'library']) expect($$(`[data-zone="${z}"]`)).toHaveLength(1);
    expect($('.deck .deck-count').textContent).toBe('55');
    expect(life()).toBe('20');
    expect(names('stack')).toEqual(['Doomsday']);
    expect($$('[data-zone="battlefield"] .tile.tapped')).toHaveLength(1);
    expect($('[data-zone="battlefield"] .tile.tapped').getAttribute('aria-label')).toBe('Underground Sea, tapped');
  });

  test('banner tells you to resolve Doomsday, pass the turn, then start your turn', () => {
    openScenario('s01');
    expect(banner()).toBe("Goal: win with Thassa's Oracle. Resolve Doomsday and build your pile.");
    button('Resolve Doomsday').click();
    expect(banner()).toBe('Build your pile: pick 5 cards from your library and graveyard, top card first.');
    expect($('.choice').getAttribute('aria-label')).toBe('Build your pile');
    expect($$('.pool-group h4').map((e) => e.textContent)).toEqual(['Wins', 'Draw and cycle', 'Mana', 'Everything else']);
    S01_PILE.forEach(addToPile);
    button('Lock in pile').click();
    expect(life()).toBe('10');
    expect(banner()).toBe('Keep playing, or pass the turn. On their turn you can still cast instants; then you untap and draw.');
    expect(buttonIn($('.more-menu'), 'Pass the turn')).toBeTruthy();
    button('Pass the turn').click();
    expect(banner()).toBe('Start your turn: untap, then draw.');
    expect($$('.more-menu .pass-btn')).toHaveLength(0);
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
    expect($$('.pool button')).toHaveLength(0);
    expect($('.pool-full').textContent).toBe('All 5 picked. Tap ✕ on a card to swap it.');
  });

  test('a name runs out once every copy is in the pile', () => {
    openScenario('s01');
    button('Resolve Doomsday').click();
    addToPile('Consider');
    expect(($('.pool button[data-name="Consider"]') as HTMLButtonElement).disabled).toBe(true);
  });

  test('tapping a hand card shows its main move first', () => {
    lock('s01', S01_PILE);
    button('Pass the turn').click();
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
    button('Pass the turn').click();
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
    button('Pass the turn').click();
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
    button('Pass the turn').click();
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
    button('Pass the turn').click();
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
    expect($('.choice').getAttribute('aria-label')).toBe('Build your pile');
    button('Undo').click();
    expect($$('.choice')).toHaveLength(0);
    expect(button('Resolve Doomsday')).toBeTruthy();
    lock('s01', S01_PILE);
    button('Pass the turn').click();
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

const S15_PILE = [ORACLE, 'Street Wraith', 'Edge of Autumn', 'Street Wraith', 'Street Wraith'];
/** s15, played wrong: Flow State takes the Oracle, and the removal answers it. */
function loseS15() {
  lock('s15', S15_PILE);
  tapTile('hand', 'Flow State');
  move('Cast ({1}{U})');
  button('Resolve').click();
  option(ORACLE);
  confirm();
  option('Edge of Autumn');
  option('Street Wraith');
  confirm();
  tapTile('hand', ORACLE);
  move('Cast (sacrifice Lotus Petal)');
  button('Resolve').click(); // the Oracle; the opponent answers its trigger
  button('Resolve').click(); // the removal
  button('Resolve').click(); // the trigger: devotion 0, four cards
}
const tapByHand = (name: string) => {
  const t = $$('[data-zone="battlefield"] .tile').find((x) => x.dataset.name === name && !x.classList.contains('tapped'));
  if (!t) throw new Error(`no untapped ${name}`);
  t.click();
  button('More moves…').click();
  move('Tap (no mana)');
};

describe('stuck, and casts that skip the rules', () => {
  test('a lost line says so, and Check is the main button', () => {
    loseS15();
    expect(banner()).toBe("You can't win from here: no card that wins is left in your hand, library or on the stack.");
    const check = buttonIn($('.bar'), 'Check');
    expect(check.classList.contains('primary')).toBe(true);
    check.click();
    expect($('.check h2').textContent).toBe("You can't win from here");
  });

  test('after lock-in, Check sits in the bar, outlined, when the banner has no button', () => {
    lock('s13', ['Street Wraith', 'Lotus Petal', ORACLE, 'Force of Will', 'Brainstorm']);
    const check = $('.bar .check-btn') as HTMLButtonElement;
    expect(check.textContent).toBe('Check');
    expect(check.classList.contains('primary')).toBe(false);
    check.click();
    expect($('.check h2').textContent).toBe('Check your pile');
  });

  test('no bar Check before lock-in or while a choice waits', () => {
    openScenario('s13');
    expect($$('.bar .check-btn')).toHaveLength(0);
    button('Resolve Doomsday').click();
    expect($$('.bar .check-btn')).toHaveLength(0);
  });

  test('a card with no legal cast says why; Cast anyway waits under More moves', () => {
    lock('s01', S01_PILE);
    button('Pass the turn').click();
    button('Start my turn').click();
    tapByHand('Island');
    tapByHand('Underground Sea');
    tapByHand('Underground Sea');
    tapTile('hand', 'Consider');
    expect($$('.moves button.primary')).toHaveLength(0);
    expect($('.moves').textContent).toContain("Can't cast it now: Not enough mana: you need 1 more.");
    button('More moves…').click();
    move('Cast anyway');
    expect(names('stack')).toEqual(['Consider']);
  });

  test("s13's Oracle: the main move sacrifices both Petals", () => {
    lock('s13', ['Street Wraith', 'Lotus Petal', ORACLE, 'Force of Will', 'Brainstorm']);
    tapTile('hand', 'Ponder');
    move('Cast ({U})');
    button('Resolve').click();
    ['Street Wraith', 'Lotus Petal', ORACLE].forEach(option);
    confirm();
    tapTile('hand', 'Street Wraith');
    move('Cycle (2 life)');
    button('Resolve').click();
    tapTile('hand', 'Lotus Petal');
    move('Cast ({0})');
    button('Resolve').click();
    tapTile('hand', 'Flow State');
    move('Cast ({1}{U})');
    button('Resolve').click();
    option(ORACLE);
    confirm();
    ['Force of Will', 'Brainstorm'].forEach(option);
    confirm();
    expect(banner()).toBe("Cast Thassa's Oracle to win.");
    tapTile('hand', ORACLE);
    expect(($('.moves button.primary') as HTMLButtonElement).textContent).toBe('Cast (sacrifice 2 Lotus Petals)');
    move('Cast (sacrifice 2 Lotus Petals)');
    button('Resolve').click();
    button('Resolve').click();
    expect(banner()).toBe('You won.');
    button('Check').click();
    expect($('.check h2').textContent).toBe('You won');
    expect($$('.check .overrides')).toHaveLength(0);
  });
});

describe('check', () => {
  const addMana = (c: string) => ($('[aria-label="Add ' + c + ' mana"]') as HTMLButtonElement).click();

  test('a win after a tool that skips the rules: "Won, but not by the rules", with the list', () => {
    lock('s01', S01_PILE);
    button('Pass the turn').click();
    button('Start my turn').click();
    addMana('U');
    addMana('U');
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
    button('Resolve').click();
    expect(banner()).toBe('You won.');
    button('Check').click();
    expect($('.check h2').textContent).toBe('Won, but not by the rules');
    expect($('.check .overrides p').textContent).toBe('You used tools that skip the rules:');
    expect($$('.check .overrides li').map((li) => li.textContent)).toEqual(['Added U mana.', 'Added U mana.']);
  });

  test('a loss keeps its reason, and the list still shows', () => {
    lock('s01', S01_PILE);
    button('Pass the turn').click();
    button('Start my turn').click();
    for (let i = 0; i < 5; i++) button('Draw').click();
    expect(banner()).toBe('You lost: You drew from an empty library.');
    buttonIn($('.bar'), 'Check').click();
    expect($('.check h2').textContent).toBe('You lost: You drew from an empty library.');
    expect($$('.check .overrides li')).toHaveLength(5);
  });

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
