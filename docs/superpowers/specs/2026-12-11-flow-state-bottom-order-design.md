# Flow State: Oracle to the bottom (s15): design

Approved by the user on 2026-12-11 ("yes build it and merge it"). The line and both wrong
plans were checked in the engine before it was proposed.

## Intent
A drill where Flow State's "rest on the bottom in any order" decides the game. Against instant
removal you must draw your whole library (devotion drops to 0), so every card but the last must
draw the next one. The Oracle has to be among Flow State's three cards and go to the very bottom.

## The spot
- Hand: Flow State. Land drop used this turn. Main phase. Opponent: instant removal.
- Battlefield: Underground Sea (tapped, it paid for Dark Ritual), Underground Sea, Underground
  Sea, Island, Lotus Petal: exactly four mana, for Flow State and the Oracle.
- Graveyard: Dark Ritual. Stack: Doomsday. Life 20, storm 2.

## Model answer
Pile, top first: Thassa's Oracle, Street Wraith, Edge of Autumn, Street Wraith, Street Wraith.
1. Lock in: life 20 → 10. Library 5. Only Doomsday is in the graveyard: Flow State takes one.
2. Cast Flow State (Sea + Island). Take a Street Wraith. Put Edge of Autumn on the bottom, then
   the Oracle under it. Library 4: Wraith, Wraith, Edge, Oracle.
3. Cycle the three Wraiths (life 10 → 4), then Edge of Autumn (sacrifice the tapped Sea). Draw
   the Oracle last. Library 0.
4. Cast Thassa's Oracle (Sea + Lotus Petal). They remove it with the trigger on the stack:
   0 ≥ 0. You win.
Other winning piles share the rule: the Oracle is in Flow State's three and goes to the very
bottom (the top three in any order; two Wraiths and two Edges also work).

## Approaches
- **Removal forces a full draw-through (chosen):** the engine supports it today.
- **Pass the turn and hide the Oracle from discard:** dropped. The engine's discard happens only
  at the start of a drill and has no opponent's turn after you build the pile.

## Tests
- The per-drill suites cover s15 (builds, pile length, the model line wins).
- New: the Oracle above Edge of Autumn leaves a card in the library and doesn't win.
- New: taking the Oracle with Flow State leaves nothing to draw with (no win).
- The drill count goes from 14 to 15; s15 joins "Brainstorm and Flow State".
