import { expect, test } from 'vitest';
import { STARTER_SCENARIOS } from '../src/scenarios/starter';
import { deckFor, playLine } from './lines';

for (const t of STARTER_SCENARIOS) for (const [i, r] of t.references.entries()) {
  // An answer the default list lacks a card for is played with that card added.
  test(`${t.id} answer ${i + 1} wins against the opponent's rules`, () => {
    expect(r.play, 'reference answer needs a play line').toBeDefined();
    expect(playLine(t, r.play!, deckFor(t, r.pile)).outcome).toEqual(expect.objectContaining({ result: 'won' }));
  });
}

test('a line that declines to pay for their Daze does not win', () => {
  const t = STARTER_SCENARIOS.find((x) => x.id === 's07')!;
  const play = t.references[0]!.play!.map((st) => (st === 'choose yes' ? 'choose no' : st));
  expect(() => playLine(t, play)).toThrow('The stack is empty.');
});

test('against Force of Will, casting the Oracle without Daze backup gets it countered', () => {
  const t = STARTER_SCENARIOS.find((x) => x.id === 's08')!;
  const play = t.references[0]!.play!.filter((st) => st !== 'cast Daze alt');
  expect(() => playLine(t, play)).toThrow();
});

test("s13: Doomsday exiles last turn's Thoughtseize, and with no instant left Flow State takes one card even after Ponder", () => {
  const t = STARTER_SCENARIOS.find((x) => x.id === 's13')!;
  const play = [
    "pile Lotus Petal|Thassa's Oracle|Force of Will|Brainstorm|Daze", 'cast Ponder', 'resolve',
    "choose Lotus Petal|Thassa's Oracle|Force of Will", 'cast Lotus Petal', 'resolve',
    'cast Flow State', 'resolve', "choose Thassa's Oracle|Force of Will",
  ];
  expect(() => playLine(t, play)).toThrow('Pick between 1 and 1');
});

test('s14: planning to take Oracle and Wraith together fails, Flow State takes one card', () => {
  const t = STARTER_SCENARIOS.find((x) => x.id === 's14')!;
  const play = ["pile Thassa's Oracle|Street Wraith|Daze|Brainstorm|Force of Will", 'cast Flow State', 'resolve', "choose Thassa's Oracle|Street Wraith"];
  expect(() => playLine(t, play)).toThrow('Pick between 1 and 1');
});

test('s14: without Flow State, cycling both Wraiths to the Oracle does not win', () => {
  const t = STARTER_SCENARIOS.find((x) => x.id === 's14')!;
  // The best try without it: the second Wraith on top, then the Oracle. Library 3 > devotion 2.
  const play = ["pile Street Wraith|Thassa's Oracle|Daze|Brainstorm|Force of Will", 'cycle Street Wraith', 'resolve', 'cycle Street Wraith', 'resolve',
    'sac Lotus Petal U', 'sac Lotus Petal U', "cast Thassa's Oracle", 'resolve', 'resolve'];
  expect(playLine(t, play).outcome?.result).not.toBe('won');
});

test('s09: with nothing to answer it, their Stifle stops the one Oracle trigger', () => {
  const t = STARTER_SCENARIOS.find((x) => x.id === 's09')!;
  const daze = t.references[1]!.play!;
  // The Daze answer up to casting the Oracle, then let their Stifle resolve.
  const play = [...daze.slice(0, daze.indexOf('cast Daze alt')), 'resolve'];
  const s = playLine(t, play);
  expect(s.zones.stack).toEqual([]);
  expect(s.outcome?.result).not.toBe('won');
});

test('s15: with the Oracle above Edge of Autumn you draw it too early and a card is left', () => {
  const t = STARTER_SCENARIOS.find((x) => x.id === 's15')!;
  const s = playLine(t, [
    t.references[0]!.play![0]!, 'cast Flow State', 'resolve', 'choose Street Wraith', "choose Thassa's Oracle|Edge of Autumn",
    'cycle Street Wraith', 'resolve', 'cycle Street Wraith', 'resolve', 'cycle Street Wraith', 'resolve',
    'sac Lotus Petal U', "cast Thassa's Oracle", 'resolve', 'resolve', 'resolve',
  ]);
  expect(s.zones.library.map((c) => c.name)).toEqual(['Edge of Autumn']);
  expect(s.outcome?.result).not.toBe('won');
});

test('s15: taking the Oracle with Flow State leaves nothing to draw with', () => {
  const t = STARTER_SCENARIOS.find((x) => x.id === 's15')!;
  const s = playLine(t, [t.references[0]!.play![0]!, 'cast Flow State', 'resolve', "choose Thassa's Oracle", 'choose Street Wraith|Edge of Autumn']);
  expect(s.zones.hand.map((c) => c.name)).toEqual(["Thassa's Oracle"]);
  expect(s.zones.library).toHaveLength(4);
});
