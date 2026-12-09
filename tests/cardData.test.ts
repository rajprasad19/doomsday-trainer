import { expect, test } from 'vitest';
import { CARD_DATA } from '../src/cards/data';
import { findCard, normalizeName } from '../src/cards/index';

/** {N} counts N, every other symbol ({B}, {U/P}, {W/U}) counts 1, {X} counts 0. */
function manaValueOf(cost: string): number {
  let mv = 0;
  for (const [, sym] of cost.matchAll(/\{([^}]+)\}/g)) {
    if (sym === 'X') continue;
    mv += /^\d+$/.test(sym!) ? Number(sym) : 1;
  }
  return mv;
}

test('Doomsday text is verbatim', () => {
  expect(findCard('Doomsday')).toMatchObject({
    cost: '{B}{B}{B}', types: ['Instant'],
    text: 'Search your library and graveyard for five cards and exile the rest. Put the chosen cards on top of your library in any order. You lose half your life, rounded up.',
  });
});

test("Thassa's Oracle text is verbatim", () => {
  expect(findCard("Thassa's Oracle")).toMatchObject({
    cost: '{U}{U}', pt: '1/3',
    text: 'When this creature enters, look at the top X cards of your library, where X is your devotion to blue. Put up to one of them on top of your library and the rest on the bottom of your library in a random order. If X is greater than or equal to the number of cards in your library, you win the game. (Each {U} in the mana costs of permanents you control counts toward your devotion to blue.)',
  });
});

test('names are unique after normalization', () => {
  expect(new Set(CARD_DATA.map((c) => normalizeName(c.name))).size).toBe(CARD_DATA.length);
});

test('every land and mana source declares produces', () => {
  for (const c of CARD_DATA) {
    if (c.types.includes('Land') && !/search your library for/i.test(c.text)) {
      expect(c.produces?.length, c.name).toBeGreaterThan(0);
    }
  }
  for (const n of ['Lotus Petal', "Lion's Eye Diamond", 'Dark Ritual']) {
    expect(findCard(n)?.produces, n).toBeDefined();
  }
});

test('mv matches cost', () => {
  for (const c of CARD_DATA) expect(manaValueOf(c.cost), c.name).toBe(c.mv);
});

test('at least 140 cards', () => {
  expect(CARD_DATA.length).toBeGreaterThanOrEqual(140);
});

test('pile cards the wiki uses are bundled', () => {
  for (const n of ['Pact of Negation', 'Ideas Unbound', "Night's Whisper", 'Predict', 'Deep Analysis', 'Baleful Strix',
    'Sheoldred, the Apocalypse', 'Undercity Sewers', 'Grindstone', 'Prismatic Ending']) {
    expect(findCard(n), n).toBeDefined();
  }
});
