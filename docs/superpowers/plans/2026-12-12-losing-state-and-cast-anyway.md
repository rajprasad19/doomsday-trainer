# Losing state and Cast anyway: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A lost or stuck line leads to Check. The Petal line casts legally in one tap. Check marks every win that used a rules-skipping tool.

**Architecture:** The engine records overrides in `GameState` (in `reduce` and `cast`), so Undo takes them back. `cast` accepts Petals to sacrifice first. `coach.ts` derives "no win left" and keeps "anyway" moves out of the main moves. The UI adds a bar Check button, moves "anyway" under More moves…, pins the More panel, and gives the Check screen its headings.

**Tech Stack:** TypeScript (strict), Vitest + jsdom, Playwright e2e scripts.

**Spec:** `docs/superpowers/specs/2026-12-12-losing-state-and-cast-anyway-design.md`

## Global Constraints
- Copy, exactly:
  - Banner: "You can't win from here: no card that wins is left in your hand, library or on the stack."
  - Check headings: "You lost: <reason>", "Won, but not by the rules", "You won", "You can't win from here", "Check your pile".
  - Note: "You used tools that skip the rules:".
  - Move labels: "Cast (sacrifice Lotus Petal)" and "Cast (sacrifice N Lotus Petals)".
  - Sheet hint: "Can't cast it now: <problem>".
- Override lines (spec section 4):
  - "Cast X without paying for it: <problem>" and "Flashed back X without paying for it: <problem>";
  - "Added U mana.", "Raised your life.", "Changed storm.", "Drew a card.";
  - "Moved X to <place>.", "Untapped X.".
- Lion's Eye Diamond is never used by the Petal plan.
- The More panel sits fully inside a 390 px and a 360 px viewport.

## Review Focus
1. A Petal plan offered when the cast fails for timing as well as mana: there must be no plan (test in Task 2).
2. "Can't win" shown while the Oracle trigger is still on the stack: must be false (Task 3).
3. Undo after a marked action must drop the line (Task 1).
4. The anyway moves vanishing entirely: they must still be reachable under More moves… (Task 4).
5. The bar's Check button during a pending choice: hidden (Task 4).

---

### Task 1: Record overrides
**Files:** `src/state.ts`, `src/actions.ts`, `src/engine/play.ts`, `tests/engine.overrides.test.ts`
**Produces:** `GameState.overrides?: string[]`.

- [ ] Tests:
  - each marked action adds its exact line: force cast, force flashback, mana +, life +, storm ±, draw, move (hand, library top and bottom), untap;
  - no line for tap, emptyMana, life −, or a legal cast;
  - `undo(applyAction(h, mana))` has no overrides.
- [ ] Run and watch it fail. Implement: a private `mark(s, line)` in `actions.ts`, plus the force branch in `cast`. Run and watch it pass.
- [ ] Commit.

### Task 2: Petal plan and the Petal cast
**Files:** `src/engine/play.ts`, `src/actions.ts` (Action type), `tests/engine.petals.test.ts`
**Produces:**
- `petalPlan(s, id, extra): { id: string; color: ManaColor }[] | undefined`. Returns `[]` when no Petal is needed, `undefined` when none helps.
- `CastOpts.petals`. Each one must be an untapped Lotus Petal; `cast` sacrifices them for their colour before checking.

- [ ] Tests:
  - s13 after Ponder and the Petal: the Oracle needs two U Petals;
  - s15 at the Oracle: one Petal;
  - lands enough → `[]`;
  - a sorcery at the opponent's end step with Petals → `undefined`;
  - LED only → `undefined`;
  - `cast` with petals puts both Petals in the graveyard and the Oracle on the stack;
  - `petals` naming a non-Petal throws.
- [ ] Fail. Implement by brute force: k = 1..n Petals, colours from the cost's coloured pips then U, the first combination whose `castCheck` passes on a clone. Pass. Commit.

### Task 3: Coach: no win left, Petal move, anyway moves out of main
**Files:** `src/engine/coach.ts`, `tests/engine.coach.test.ts`
**Produces:**
- `noWinLeft(s, extra): boolean`;
- `anywayMoves(s, id, extra): Move[]`;
- `mainMoves` no longer returns force moves;
- the `'draw'` CoachButton kind is removed.

- [ ] Tests:
  - `noWinLeft`: s15 losing line → true; Oracle in library → false; Oracle trigger on stack → false; Jace on battlefield → false; before lock-in → false;
  - the banner text and Check button when no win is left;
  - "Cast (sacrifice 2 Lotus Petals)" is the primary move for the s13 Oracle;
  - the banner "Cast Thassa's Oracle to win." when the Petal plan works;
  - update the three existing "Cast anyway" tests: main moves without it, `anywayMoves` with it.
- [ ] Fail, implement, pass, commit.

### Task 4: Table UI
**Files:** `src/ui/drill.ts`, `src/ui/styles.css`, `tests/ui.drill*.test.ts` (whichever exists for the table)
- [ ] Tests:
  - after lock-in with no banner button, the bar has an outlined Check (not `.primary`);
  - none while a choice is pending;
  - a card with only anyway moves shows "Can't cast it now: …" and, under More moves…, "Cast anyway".
- [ ] Fail, implement, pass. CSS: `.more-body { position: fixed; right: 8px; bottom: 68px; width: min(340px, calc(100vw - 16px)); }`. Commit.

### Task 5: Check screen
**Files:** `src/ui/checkView.ts`, `tests/ui.check*.test.ts`
- [ ] Tests: the five headings in order of precedence, and the overrides note with its lines.
- [ ] Fail, implement, pass, commit.

### Task 6: e2e
**Files:** `e2e/play.mjs` (new), `package.json` (`e2e` runs it)
- [ ] At 390 and 360:
  - s13 won through the Petal move with no "Cast anyway" tapped; Check heading "You won";
  - s15's losing line shows the banner and the purple Check;
  - the open More panel is fully inside the viewport, with and without a middle button;
  - a win after Add mana gives "Won, but not by the rules".
- [ ] Run `npm test`, `npm run typecheck`, `npm run build`, `npm run e2e`. Commit.

## Rulings made while building
- `petalPlan` lives in `src/engine/play.ts`, not `cost.ts` as the spec suggested. It needs
  `castCheck`, and `play.ts` already imports `cost.ts`, so putting it in `cost.ts` would create an
  import cycle. Cost if wrong: none; only the location differs.
- `markOverride` lives in `src/state.ts`, so `play.ts` (for Cast anyway) and `actions.ts` share
  it without importing each other.
- Coach tests 5, 6 and 8 set up a locked pile with no win anywhere, which the new rule correctly
  calls "can't win". Their libraries now hold an Oracle, so they keep testing what they were
  written for. Cost if wrong: none; the behaviour under test is unchanged.
- `draw` with `n > 1` reads "Drew N cards."; the UI only ever draws one.
- Final review: a self-review, since no reviewer agent was asked for. No defects found.
