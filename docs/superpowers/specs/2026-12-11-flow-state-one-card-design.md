# Flow State, one card (s14): design

Approved by the user on 2026-12-11 ("looks good"). The line was checked in the engine before
it was proposed.

## Intent
The companion to s13. Flow State's bonus is off: Doomsday exiled the Ponder and Dark Ritual
cast earlier this turn, so only Doomsday (an instant) is in the graveyard and Flow State takes
one card. The player must build for one card, with the second Street Wraith placed just under
the three cards Flow State looks at.

## Goals
- One new drill, s14 "Flow State, one card", difficulty 2, main phase, no opponent interaction,
  in the "Brainstorm and Flow State" group.

## Non-goals
- Bottom ordering. With Thassa's Oracle a two-card library wins in any order, so the order of
  the bottom two never matters here. A drill where it matters needs a pass-the-turn pile or
  interaction, which is a separate drill.
- No engine or UI changes.

## Approaches
- **Build for one card (chosen):** the graveyard looks like the bonus is on, but Doomsday
  exiles it. The lesson is counting the graveyard after Doomsday and placing the next draw.
- **Bottom ordering decides the game:** dropped (see Non-goals).

## The spot
- Hand: Flow State, Street Wraith. Land drop used this turn.
- Battlefield: Island (tapped, it paid for Ponder), Underground Sea (tapped, it paid for Dark
  Ritual), Underground Sea, Underground Sea, Lotus Petal, Lotus Petal.
- Graveyard: Ponder, Dark Ritual. Stack: Doomsday. Life 20, storm 3.

## Model answer
Pile, top first: Thassa's Oracle, Brainstorm, Daze, Street Wraith, Force of Will.
1. Lock in: life 20 → 10. Library 5. Ponder and Dark Ritual are exiled.
2. Cast Flow State (Sea + Sea). Only Doomsday is in the graveyard, so take one card: Thassa's
   Oracle. Brainstorm and Daze go to the bottom. Library 4.
3. Cycle Street Wraith (life 10 → 8). Draw the second Street Wraith. Library 3.
4. Cycle it (life 8 → 6). Draw Force of Will. Library 2.
5. Cast Thassa's Oracle (both Lotus Petals for blue). Devotion 2 ≥ 2. You win.
Swapping the Oracle and the second Wraith (take the Wraith, draw the Oracle) also wins; the
"why" says so.

## Tests
- The per-drill suites pick s14 up: it builds with no hidden answers, the pile length is right,
  and the model line wins.
- New: planning to take Oracle and Wraith together fails (Flow State offers one card).
- New: without Flow State, cycling both Wraiths to the Oracle doesn't win (library too big).
- The drill count goes from 13 to 14 in the tests that pin it.
