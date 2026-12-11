import { describe, expect, test } from 'vitest';
import { expandMain, formatDecklist, parseDecklist } from '../src/decklist';
import { DEFAULT_LIST_TEXT } from '../src/defaultList';

const total = (es: { count: number }[]) => es.reduce((n, e) => n + e.count, 0);

describe('parseDecklist', () => {
  test('parses plain counts and 4x', () => {
    const r = parseDecklist('4 Doomsday\n2x Thassa\'s Oracle');
    expect(r.main).toEqual([
      { count: 4, name: 'Doomsday', known: true },
      { count: 2, name: "Thassa's Oracle", known: true },
    ]);
    expect(r.errors).toEqual([]);
  });

  test('blank line splits sideboard when no header', () => {
    const r = parseDecklist('4 Doomsday\n\n2 Duress');
    expect(r.main.map((e) => e.name)).toEqual(['Doomsday']);
    expect(r.side.map((e) => e.name)).toEqual(['Duress']);
  });

  test('Sideboard header + blank lines', () => {
    const r = parseDecklist('4 Doomsday\n\n4 Brainstorm\nSideboard:\n\n2 Duress');
    expect(r.main.map((e) => e.name)).toEqual(['Doomsday', 'Brainstorm']);
    expect(r.side.map((e) => e.name)).toEqual(['Duress']);
  });

  test('SB: prefix', () => {
    const r = parseDecklist('4 Doomsday\nSB: 2 Duress');
    expect(r.side).toEqual([{ count: 2, name: 'Duress', known: true }]);
  });

  test('Arena format with set codes', () => {
    const r = parseDecklist('Deck\n4 Doomsday (WTH) 5\n4 Brainstorm (STA) 13\n\nSideboard\n2 Duress (M21) 96');
    expect(r.main.map((e) => e.name)).toEqual(['Doomsday', 'Brainstorm']);
    expect(r.side.map((e) => e.name)).toEqual(['Duress']);
    expect(r.unknown).toEqual([]);
  });

  test('CRLF line endings', () => {
    const r = parseDecklist('4 Doomsday\r\n4 Brainstorm\r\n\r\n2 Duress\r\n');
    expect(total(r.main)).toBe(8);
    expect(total(r.side)).toBe(2);
    expect(r.errors).toEqual([]);
  });

  test('merges duplicate lines', () => {
    const r = parseDecklist('2 Doomsday\n2 doomsday');
    expect(r.main).toEqual([{ count: 4, name: 'Doomsday', known: true }]);
  });

  test('split card front name resolves', () => {
    const r = parseDecklist('1 Brazen Borrower // Petty Theft');
    expect(r.main).toEqual([{ count: 1, name: 'Brazen Borrower', known: true }]);
  });

  test('comments are ignored', () => {
    const r = parseDecklist('// my list\n# notes\n4 Doomsday');
    expect(r.main).toHaveLength(1);
    expect(r.errors).toEqual([]);
  });

  test('unknown card kept with suggestion', () => {
    const r = parseDecklist('1 Thasas Orcle\n1 Totally Made Up');
    expect(r.main).toEqual([
      { count: 1, name: 'Thasas Orcle', known: false },
      { count: 1, name: 'Totally Made Up', known: false },
    ]);
    expect(r.unknown).toEqual(['Thasas Orcle', 'Totally Made Up']);
    expect(r.suggestions).toEqual({ 'Thasas Orcle': "Thassa's Oracle" });
  });

  test('user-defined cards count as known', () => {
    const r = parseDecklist('1 Homebrew', [{ name: 'Homebrew', cost: '', mv: 0, types: ['Land'], text: '', tags: [] }]);
    expect(r.main[0]?.known).toBe(true);
  });

  test('warns below 60 cards, not at 60', () => {
    expect(parseDecklist('4 Doomsday\n56 Island').warnings).toEqual([]);
    expect(parseDecklist('4 Doomsday\n55 Island').warnings)
      .toContain('Main deck has 59 cards (Legacy needs at least 60)');
  });

  test('warns on 5 copies of a non-basic', () => {
    const r = parseDecklist('5 Doomsday\n55 Island');
    expect(r.warnings).toContain('5 copies of Doomsday (the limit is 4)');
  });

  test('errors on garbage line with line number', () => {
    const r = parseDecklist('4 Doomsday\nfour brainstorm');
    expect(r.errors).toEqual([{ line: 2, text: 'four brainstorm', message: "Couldn't read this line" }]);
  });

  test('Commander header is an error', () => {
    const r = parseDecklist('Commander\n1 Doomsday');
    expect(r.errors[0]?.message).toBe('Commander lists aren\'t Legacy lists');
  });
});

const ESPER_MEANDECK = `4 Baleful Strix
1 Street Wraith
1 Thassa's Oracle
2 Teferi, Time Raveler
4 Brainstorm
1 Consider
4 Dark Ritual
4 Doomsday
2 Duress
1 Edge of Autumn
2 Flusterstorm
4 Force of Will
1 Lion's Eye Diamond
2 Lotus Petal
4 Ponder
1 Predict
3 Preordain
1 Thoughtseize
1 Unearth
1 Cavern of Souls
1 Marsh Flats
1 Tundra
4 Polluted Delta
1 Scrubland
4 Flooded Strand
1 Island
1 Swamp
3 Underground Sea

Sideboard
1 Dakkon, Shadow Slayer
1 Force of Negation
2 Monastery Mentor
1 Nihil Spellbomb
1 Plains
3 Prismatic Ending
4 Swords to Plowshares
2 Tombstalker
`;

test("a second real list (Esper Meandeck from doomsday.wiki) only lacks sideboard oddities", () => {
  const r = parseDecklist(ESPER_MEANDECK);
  expect(total(r.main)).toBe(60);
  expect(total(r.side)).toBe(15);
  expect(r.errors).toEqual([]);
  expect(r.unknown).toEqual(['Dakkon, Shadow Slayer', 'Monastery Mentor', 'Nihil Spellbomb', 'Tombstalker']);
});

describe('default list', () => {
  test('is the mtgtop8 Flow State list: 4 Flow State, 3 Thoughtseize, 1 Swamp, no Cabal Ritual or Pact', () => {
    const r = parseDecklist(DEFAULT_LIST_TEXT);
    const count = (n: string) => r.main.find((e) => e.name === n)?.count ?? 0;
    expect(['Flow State', 'Thoughtseize', 'Street Wraith', 'Lotus Petal', 'Personal Tutor', 'Swamp', 'Undercity Sewers', 'Cabal Ritual', 'Pact of Negation'].map(count))
      .toEqual([4, 3, 3, 2, 2, 1, 1, 0, 0]);
  });

  test('parses with 60 main, 15 side, no unknown, no errors', () => {
    const r = parseDecklist(DEFAULT_LIST_TEXT);
    expect(total(r.main)).toBe(60);
    expect(total(r.side)).toBe(15);
    expect(r.unknown).toEqual([]);
    expect(r.errors).toEqual([]);
    expect(r.warnings).toEqual([]);
  });

  test('expandMain repeats names by count', () => {
    const names = expandMain(parseDecklist(DEFAULT_LIST_TEXT));
    expect(names).toHaveLength(60);
    expect(names.filter((n) => n === 'Doomsday')).toHaveLength(4);
  });
});

test('formatDecklist round-trips through parseDecklist', () => {
  const r = parseDecklist(DEFAULT_LIST_TEXT);
  const again = parseDecklist(formatDecklist(r));
  expect(again.main).toEqual(r.main);
  expect(again.side).toEqual(r.side);
});
