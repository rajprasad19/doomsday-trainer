# Flow State drill (s13): design

Approved by the user on 2026-12-11 ("approved, build it and auto merge").

## Intent
The stock list now plays 4 Flow State, and no drill uses it. This drill teaches its bonus:
Flow State puts **two** of the top three into your hand when your graveyard holds an instant
card and a sorcery card. In this list Doomsday and Dark Ritual are instants and Thoughtseize
is a sorcery, so a Thoughtseize from an earlier turn switches the bonus on.

## Goals
- One new drill, s13 "Flow State's bonus", difficulty 2, main phase, no opponent interaction.
- Its model answer is played through by the engine in the tests, like every other drill.

## Non-goals
- No new engine rules (Flow State already works) and no UI changes.
- No change to the existing 12 drills.

## Approaches
- **Bonus on (chosen):** Thoughtseize sits in the graveyard, so Flow State takes Oracle and
  Street Wraith together and four mana is enough. It's the most natural Flow State spot this
  list makes, and it teaches the rule most players get wrong.
- **Bonus off, bottom ordering:** Flow State takes one card. Dropped, because with a five-card
  pile it needs extra cards and mana to win, and the lesson blurs.
- **Flow State as a pile card:** Dropped, because it's less natural than casting it from hand.

## The spot
- Hand: Flow State. Land drop used this turn.
- Battlefield: Underground Sea (tapped, it paid for Dark Ritual), Underground Sea, Underground
  Sea, Island, Lotus Petal.
- Graveyard: Thoughtseize (cast last turn), Dark Ritual. Stack: Doomsday. Life 18, storm 2.

## Model answer
Pile, top first: Thassa's Oracle, Street Wraith, then any three. The reference uses
Force of Will, Brainstorm, Daze.
1. Lock in: life 18 → 9. Library 5.
2. Cast Flow State (Sea + Island). Instant and sorcery in the graveyard, so take Oracle and
   Wraith; Force of Will goes to the bottom. Library 3.
3. Cycle Street Wraith (life 9 → 7). Draw Brainstorm. Library 2.
4. Cast Thassa's Oracle (Sea + Lotus Petal for blue). Devotion 2 ≥ 2. You win.

## Tests
- The existing per-drill suites pick s13 up automatically: it builds from the stock list with
  no hidden answers, the pile length is right, and the model line wins.
- A new test: with Thoughtseize removed from the graveyard, Flow State offers one card and the
  model line fails.

## Left to the builder
Exact wording of the brief and the "why", within the house style of the other drills.
