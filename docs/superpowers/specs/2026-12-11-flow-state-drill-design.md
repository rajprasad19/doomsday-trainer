# Flow State drill (s13): design

Approved by the user on 2026-12-11 ("approved, build it and auto merge").

**Amended during the build:** the approved line was wrong. Doomsday exiles your graveyard, so
a Thoughtseize from last turn is gone when Flow State resolves, and only Doomsday (an instant)
is there. The drill now has Ponder in hand: cast it first and a sorcery joins the instant.
Ponder, Flow State and Oracle cost five mana against four sources, so the pile puts the second
Lotus Petal on top for Ponder to draw. Difficulty goes from 2 to 3. The sections below
describe the amended drill.

## Intent
The stock list now plays 4 Flow State, and no drill uses it. This drill teaches its bonus:
Flow State puts **two** of the top three into your hand when your graveyard holds an instant
card and a sorcery card. In this list Doomsday and Dark Ritual are instants and Thoughtseize
is a sorcery, so a Thoughtseize from an earlier turn switches the bonus on.

## Goals
- One new drill, s13 "Flow State's bonus", difficulty 3, main phase, no opponent interaction.
- Its model answer is played through by the engine in the tests, like every other drill.

## Non-goals
- No new engine rules (Flow State already works) and no UI changes.
- No change to the existing 12 drills.

## Approaches
- **Bonus on (chosen):** cast a sorcery after Doomsday (Ponder), so Flow State takes two of the
  top three. It teaches the rule and the trap: Doomsday exiles the graveyard you had.
- **Bonus off, bottom ordering:** Flow State takes one card. Dropped, because with a five-card
  pile it needs extra cards and mana to win, and the lesson blurs.
- **Flow State as a pile card:** Dropped, because it's less natural than casting it from hand.

## The spot
- Hand: Ponder, Flow State. Land drop used this turn.
- Battlefield: Underground Sea (tapped, it paid for Dark Ritual), Underground Sea, Underground
  Sea, Island, Lotus Petal.
- Graveyard: Thoughtseize (cast last turn), Dark Ritual. Stack: Doomsday. Life 18, storm 2.

## Model answer
Pile, top first: Lotus Petal, Thassa's Oracle, Force of Will, Brainstorm, Daze.
1. Lock in: life 18 → 9. Library 5. Thoughtseize and Dark Ritual are exiled.
2. Cast Ponder (Island). Keep Lotus Petal, Oracle, Force of Will on top; draw Lotus Petal. Library 4.
3. Cast Lotus Petal.
4. Cast Flow State (Sea + Sea). Doomsday is an instant and Ponder a sorcery: take Oracle and
   Force of Will; Brainstorm goes to the bottom. Library 2.
5. Cast Thassa's Oracle (both Lotus Petals for blue). Devotion 2 ≥ 2. You win.

## Tests
- The existing per-drill suites pick s13 up automatically: it builds from the stock list with
  no hidden answers, the pile length is right, and the model line wins.
- A new test: Flow State cast before Ponder offers one card (last turn's Thoughtseize was exiled).
- The drill list puts s13 with s03 under "Brainstorm and Flow State" (the group was "Brainstorm").

## Left to the builder
Exact wording of the brief and the "why", within the house style of the other drills.
