# Pass the Turn Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make Doomsday a sorcery and turn the six end-step drills (and Random spot) into real pass-the-turn lines.

**Architecture:** A new `passTurn` action moves from your main phase to the opponent's turn (`step: 'oppEnd'`) once, when `canPass` allows. The existing `startTurn` then untaps and draws. Templates gain `passTurn`; an old `step: 'oppEnd'` template is read as main phase plus `passTurn`. The banner and the More menu offer the pass.

**Tech Stack:** TypeScript, Vitest + jsdom, Playwright e2e.

**Spec:** `docs/superpowers/specs/2026-12-17-pass-the-turn-design.md`

## Global Constraints
- Doomsday's types: `['Sorcery']`.
- `canPass?: boolean` on `GameState`; missing means false.
- Pass banner: "Keep playing, or pass the turn. On their turn you can still cast instants; then you untap and draw." Button: "Pass the turn".
- Shared brief: "You cast Doomsday in your main phase. Resolve it, build the pile, then pass the turn. On their turn the opponent only uses what's shown. Then untap and draw."
- s01 title: "Pass the turn, untap and draw". Tag `end step` → `pass the turn`.
- Spot choice: "Win this turn / May pass the turn / Random".
- Goal line when the drill can't pass: "Goal: win this turn with Thassa's Oracle. Resolve Doomsday and build your pile."

## Review Focus
1. An in-progress game saved before this change (step `oppEnd`, no `canPass`) still offers Start my turn. Test in Task 2.
2. Undo after Pass the turn restores the main phase, storm and the right to pass. Test in Task 1.
3. The same spot code still deals the same cards whatever the pass choice (the random sequence is kept). Test in Task 4.
4. An imported custom drill with `step: 'oppEnd'` and Doomsday in hand can cast Doomsday. Test in Task 3.
5. Pass the turn isn't offered while a choice is pending or a spell is on the stack. Test in Task 2.

---

### Task 1: Engine — Doomsday is a sorcery, and `passTurn`
**Files:** Modify `src/cards/data.ts`, `src/state.ts`, `src/actions.ts`, `tests/lines.ts`. Test `tests/engine.play.test.ts`, `tests/actions.test.ts`, `tests/history.test.ts`.

**Interfaces:**
- Produces:
  - `GameState.canPass?: boolean`.
  - `Action` `{ type: 'passTurn' }`.
  - `canPassTurn(s: GameState): boolean`, exported from `src/actions.ts`.
  - The lines.ts verb `passTurn`.

- [ ] Tests:
  - Doomsday from hand at `oppEnd`: `castCheck` problems include "Sorceries can't be cast at the opponent's end step."
  - `canPassTurn` is false before lock-in, with a card on the stack, with a pending choice, at `oppEnd`, and with `canPass` false or missing. It is true for a locked pile with an empty stack in main phase and `canPass: true`.
  - `reduce(passTurn)` throws `"You can't pass the turn now."` when `canPassTurn` is false.
  - Otherwise `reduce(passTurn)`:
    - sets `step: 'oppEnd'`, `storm: 0` and an empty mana pool;
    - sets `canPass: false`;
    - logs a line containing "You pass the turn.".
  - `startTurn` removes the note "Land drop used this turn." and keeps other notes.
  - Undo after passTurn restores step `main`, the storm and `canPass: true`.
- [ ] Watch them fail, implement, watch them pass. Run `npx vitest run` and `npx tsc --noEmit -p .`. Commit.

### Task 2: Banner and buttons
**Files:** Modify `src/engine/coach.ts`, `src/ui/drill.ts`. Test `tests/engine.coach.test.ts`, `tests/ui.drill.test.ts`.

**Interfaces:**
- Consumes: `canPassTurn` (Task 1).
- Produces: `CoachButton.kind` gains `'passTurn'`.

- [ ] Tests:
  - **Banner:** when `canPassTurn` is true and the Oracle can't win now, the banner shows the pass text with button `{label:'Pass the turn', kind:'passTurn'}`. When the Oracle can win now, the banner keeps "Cast Thassa's Oracle to win.".
  - **Saved game:** a state with `step: 'oppEnd'`, a locked pile and no `canPass` still shows "Start my turn".
  - **Goal line:** before lock-in it reads "win this turn" when `canPass` is false, and the existing goal text when it is true.
  - **Not offered:** no pass button while a choice is pending or something is on the stack.
  - **UI:** the banner's Pass the turn button moves to `oppEnd`, and the More menu shows a "Pass the turn" button only while allowed.
- [ ] Fail, implement, pass. Commit.

### Task 3: Templates and the six drills
**Files:** Modify `src/scenarios/types.ts`, `src/scenarios/build.ts`, `src/scenarios/starter.ts`, `src/ui/drills.ts`, `src/ui/links.ts`. Test `tests/build.test.ts`, `tests/starter.test.ts`, plus the existing reference-line replays.

**Interfaces:**
- Produces: `ScenarioTemplate.passTurn?: boolean`. `buildFromTemplate` sets `s.canPass`. A template with `step: 'oppEnd'` builds as `step: 'main'` with `canPass: true`.

- [ ] Tests:
  - `oppEnd` template → `step: 'main'`, `canPass: true`.
  - `passTurn: true` template → `canPass: true`. Default → `canPass` false or missing.
  - An imported `oppEnd` custom drill with Doomsday in hand can cast it (`castCheck` ok).
  - Every starter drill has `step: 'main'`, and none has the `end step` tag.
  - Validation still accepts `'oppEnd'` and accepts a boolean `passTurn`.
- [ ] Rewrite s01, s07, s08, s09, s10 and s12: step, `passTurn: true`, the tag, the brief, the s01 title. In each reference, `play` gets `passTurn` before `startTurn`, and `line` gets "Pass the turn." in the untap step. Update the tag in drills.ts and links.ts.
- [ ] Run the reference replays. Any reference that no longer wins: trace it again by hand, fix it, and record a ruling.
- [ ] Commit.

### Task 4: Random spot
**Files:** Modify `src/scenarios/random.ts`, `src/ui/spot.ts`, `src/ui/app.ts` (types only). Test `tests/random.test.ts`, `e2e/play.mjs`.

**Interfaces:**
- Produces: `SpotOptions` becomes `{ pass?: boolean | 'random'; interaction?: … }`. The `step` field is removed. Every spot has `step: 'main'`.

- [ ] Tests:
  - Every dealt spot is `main`.
  - `pass: true` → `canPass: true`; `pass: false` → no pass.
  - For one seed, every zone's cards are the same for `pass` true, false and random. The random pick stays at the same point in the random sequence.
  - Doomsday in hand passes `castCheck`.
- [ ] Spot UI: a select `#spot-pass` (aria-label "Turn") with options random "Random", `no` "Win this turn" and `yes` "May pass the turn".
- [ ] e2e `play.mjs`: play s01 through Pass the turn → Start my turn → won.
- [ ] Commit.

### Finish
- Run `npx vitest run`, `npx tsc --noEmit -p .`, `npm run build`, `npm run e2e` and `SMOKE_WIDTH=360 node e2e/smoke.mjs`.
- Self-review, push, open the PR, wait for CI, merge, republish the artifact.

## Rulings made while building
- **s13 has a new answer and title ("Flow State with no instant").** The old answer used Doomsday as the instant that triggers Flow State's two-card bonus. With Doomsday a sorcery, the graveyard holds two sorceries and no instant, so Flow State gives one card. The bonus can't be reached with the drill's mana: Brainstorm would need a sixth mana, and Dark Ritual would use up a blue source. The new answer cycles a Street Wraith to make up the card. If this is wrong, the drill teaches a weaker line than exists.
- **s14's explanation called Doomsday "an instant".** Its conclusion (Flow State takes one card) still holds, so only the wording changed.
- **Tests that asserted the old type now assert the truth:** card data, the tile type, and Personal Tutor (which can now find Doomsday).
- **The pass-button UI tests live in Task 3, not Task 2.** No drill allowed passing until the drills changed.
- **The random spot always draws its pass pick**, so a spot code deals the same cards whatever the pass choice. Codes dealt with the default "Random" timing are unchanged. Codes dealt with a fixed timing before this change now deal different cards. Cost if wrong: a few old shared codes change.
- **No reference line needed re-tracing.** All nine pass-the-turn answers still win with the pass added.
- **The final review was a self-review**, not a fresh reviewer.
