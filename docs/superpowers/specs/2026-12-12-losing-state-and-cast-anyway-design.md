# Losing state and "Cast anyway": design

Asked for by the user on 2026-12-12 after a phone-sized playthrough ("yes, design the losing
state and Cast anyway fixes"; scope of the record: "broad").

## Intent
Two problems found while playing s13 and s15 at 390 px:

1. **A lost line is a dead end.** In s15 the removal took the Oracle and its trigger resolved
   with no win. The banner went on saying "Library 4 · devotion 2. Get 4 down to 2 or less.",
   the bar showed only Undo and More, Check was inside More, and the More panel hung off the
   left edge of the screen. The drills against interaction teach by losing, so losing has to
   lead somewhere.
2. **Check can call a free win a win.** Auto-payment never sacrifices Lotus Petal, so in both
   Flow State drills the correct line offers only "Cast anyway" for the Oracle. Tapping it casts
   for free, the Petals stay on the battlefield, and Check says "You won". The same holds for any
   tool that skips the rules (Add mana, moving a card by hand, Draw from More).

The why: Check is where you learn whether your plan worked. It has to say plainly when you
couldn't win and when a win didn't follow the rules.

## Goals
- When no card that wins is left, the table says so and Check is the main button.
- Check can be reached in one tap at any point after lock-in, on a phone.
- The correct Petal line has a legal one-tap cast that sacrifices the Petal.
- Every win that used a rules-skipping tool is marked on the Check screen, with what was skipped.

## Non-goals
- Grading for you. Got it / Close / Missed stay your call. The mark informs, it doesn't grade.
- Detecting every dead end (for example an Oracle stuck under cards you can't draw). The
  always-present Check button covers those.
- The other playthrough findings: Lock in below the fold, silent draws, duplicate banner text,
  raw mana codes like "({1}{U})", the long drill list. They are separate work.
- A Petal-aware flashback or alternative cost. Only a normal cast from hand.

## Anti-goals
- "You can't win from here" while a win is still possible. A false alarm teaches the wrong thing,
  so detection is deliberately narrow: a missed dead end is acceptable, a false one is not.
- Burning a Petal without the move saying so.
- Taking away the sandbox. Every tool stays available; only its placement and the record change.

## Approaches

### Losing state
- **Derived "can't win" banner plus an always-present Check button (chosen).** The banner
  explains the clear case; the button covers the cases detection can't see. No engine rule
  changes, and you can keep playing or undo.
- An engine `outcome` of `lost` when no win is left: rejected. It isn't a loss by the rules, and
  `reduce` refuses every action once there is an outcome, so you couldn't keep exploring.
- Only the always-present Check button: rejected. It gives you a way out but no explanation,
  and the stale "Get 4 down to 2" banner would stay.

### Cast anyway
- **A Petal-aware cast, "Cast anyway" moved under "More moves…", and a record of every
  rules-skipping tool (chosen; the user picked the broad record).**
- Remove "Cast anyway": rejected. It is the escape for engine gaps and pasted custom cards.
- Let auto-payment sacrifice Petals silently: rejected. It spends a Petal without saying so,
  and the Petal is often the point of the drill.
- Record only "Cast anyway" and "Flashback anyway" (narrow): rejected by the user. Add mana
  fakes a win just as well, so Check still couldn't say whether a win was real.

## Design

### 1. "You can't win from here"
A pure function, `noWinLeft(s, extra): boolean`, true when all of these hold:
- the pile is locked, and there is no `outcome` and no pending choice;
- no card whose definition text contains "win the game" is in the hand, the library, or on the
  stack (as a spell, or as a trigger whose source card has that text);
- no such card is on the battlefield, except Thassa's Oracle: its win is an enters trigger that
  has already happened. (Jace, Wielder of Mysteries on the battlefield still counts.)

Matching on the text "win the game" covers the Oracle, Jace and a pasted Laboratory Maniac.

In `coach()`, right after the `outcome` case:
- text: "You can't win from here: no card that wins is left in your hand, library or on the stack."
- button: `{ label: 'Check', kind: 'check' }`, the primary button, as for a win or a loss.

### 2. Check in the bar
- When the pile is locked and the banner has no button, the bar's middle slot shows a Check
  button with the normal (outlined) style, not the purple primary one. It opens the Check
  screen, like the coach's Check.
- Check stays in the More menu as well.
- The unused `'draw'` kind of `CoachButton` is removed (see 4: every `draw` action is now a
  tool that skips the rules).

### 3. The More panel stays on screen
`.more-body` is positioned against the screen, not the More button: pinned to the right edge
with an 8 px margin, just above the bar, at most `100vw − 16px` wide. It must sit fully inside
the viewport at 390 and 360 px, with and without a button in the bar's middle slot.

### 4. The record of rules-skipping tools
`GameState` gains `overrides?: string[]`, one line per use, oldest first. `reduce` appends to it,
so Undo removes a line with the action and nothing else has to track it. Sessions are not
stored between visits, so there's nothing to migrate.

| Action | Marked when | Line |
|---|---|---|
| `cast` with `force` and a failed check | always | "Cast Thassa's Oracle without paying for it: Not enough mana: you need 2 more." (the check's first problem) |
| the same with `mode: 'flashback'` | always | "Flashed back X without paying for it: …" |
| `mana` | `delta > 0` | "Added U mana." |
| `counter` life | `delta > 0` | "Raised your life." |
| `counter` storm | any change | "Changed storm." |
| `draw` | always | "Drew a card." |
| `move` | always | "Moved Lotus Petal to your hand." (zone and top/bottom as in the move) |
| `tap` | `tapped: false` | "Untapped Underground Sea." |

Not marked, because they can't help you win: Tap (no mana), Empty pool, lowering life.
Repeated uses of the same tool each get a line, so the list shows how often. The lines don't say
"by hand": the note above them (section 7) does.

### 5. The Petal-aware cast
- A pure function in `cost.ts`, `petalPlan(s, id, extra): { id: string; color: ManaColor }[] | undefined`:
  the fewest untapped Lotus Petals that let a normal cast from hand go through. Lands and the pool
  are used first. Each Petal makes a colour the cost still lacks, else blue. Undefined when no
  number of Petals is enough, or when the cast fails for a reason other than mana (timing, for
  example). Lion's Eye Diamond is never used.
- The `cast` action gains `petals?: { id: string; color: ManaColor }[]`. `cast` sacrifices them
  for their colours first, then auto-pays as usual. It's one action, so it's one Undo step.
- In `handMoves`: when the plain cast fails and `petalPlan` returns a plan, offer
  "Cast (sacrifice Lotus Petal)" or "Cast (sacrifice 2 Lotus Petals)" as the cast move. It is the
  primary move when it comes first, as Cast is today.
- The "Cast Thassa's Oracle to win." banner also shows when the Oracle can be cast with a Petal plan.
- Sacrificing a Petal by hand still works.

### 6. "Cast anyway" moves down
- "Cast anyway" and "Flashback anyway" are no longer main moves. They appear under
  "More moves…", with their warning.
- When a card has no legal main move, its sheet says why in place of the button:
  "Can't cast it now: Not enough mana: you need 2 more." It keeps "More moves…" and "Card text".

### 7. The Check screen
The heading, first case that applies:
1. `outcome` lost: "You lost: <reason>" (as today).
2. `outcome` won with overrides: "Won, but not by the rules".
3. `outcome` won: "You won".
4. `noWinLeft`: "You can't win from here".
5. Otherwise: "Check your pile" (as today).

When `overrides` is not empty, a note under the heading: "You used tools that skip the rules:"
and the lines. This shows whatever the heading is, for drills and random spots alike.

## Tests the builder should pin
- `noWinLeft`:
  - s15's losing line → true;
  - the Oracle still in the library → false;
  - the Oracle trigger on the stack → false;
  - Jace on the battlefield → false;
  - before lock-in → false.
- `petalPlan`:
  - s13's Oracle (lands all tapped) → two Petals, both blue;
  - s15's Oracle → one Petal;
  - lands enough → no plan used;
  - a sorcery with a spell on the stack → undefined;
  - Lion's Eye Diamond alone → undefined.
- `coach` / `mainMoves`:
  - the Petal move label and primary flag;
  - "Cast anyway" is not a main move;
  - the "can't win" banner and its Check button.
- `reduce`: one line per marked action, none for the unmarked ones, and Undo removes it.
- UI:
  - the bar's outlined Check after lock-in;
  - the Check headings and the overrides note.
- e2e at 390 and 360:
  - s13 won through the Petal move with no "Cast anyway", Check says "You won";
  - s15's losing line shows the banner and the Check button;
  - the More panel is fully inside the viewport;
  - a win after Add mana shows "Won, but not by the rules".
- The existing coach tests that expect "Cast anyway" as a main move change to match section 6.

## Calls I made (check these)
- The narrow detection rule, and the Oracle-on-the-battlefield exception.
- The banner and Check wording above.
- Which tools are marked and which aren't (the table in section 4).
- Removing the unused `'draw'` coach button kind.
- One line per use rather than one per tool.
- No automatic grade change for a marked win.

## Left to the builder
- How `petalPlan` searches (Petals are few, so trying one, then two, is fine).
- Exact CSS values beyond the constraints in section 3.
- Where `noWinLeft` lives (`coach.ts` or a small module of its own).
