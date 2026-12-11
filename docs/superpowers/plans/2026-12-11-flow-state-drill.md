# Flow State Drill Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add drill s13 "Flow State's bonus" to the starter drills.

**Architecture:** One new `ScenarioTemplate` appended to `STARTER_SCENARIOS` in `src/scenarios/starter.ts`. The existing per-drill suites (`tests/starter.test.ts`, `tests/engine.lines.test.ts`) pick it up automatically. A new negative test shows the line depends on the sorcery in the graveyard.

**Tech Stack:** TypeScript, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-11-flow-state-drill-design.md`

## Global Constraints
- id `s13`, title `Flow State's bonus`, difficulty 2, tags `['main phase', 'flow state']`, step `main`, interaction `['none']`.
- The board, life 18, storm 2 and the model answer are exactly as in the spec.
- Copy follows the other drills' style: numbered line steps that state the library count and life.

## Review Focus
- Drill order: s13 comes last, so the home screen's "next drill" for a new player is still s01.
- The drill count shown on the home screen goes from 12 to 13; tests that hard-code 12 must be updated, not loosened.
- The answer must win only because of the bonus: without Thoughtseize in the graveyard, Flow State offers one card and the line fails (this is the new negative test).
- The Check screen's reference pile has 5 cards, as `pileRequirement` requires (covered by the existing per-drill test).
- The stock list holds every card the template and pile use (Flow State 4, Thoughtseize 3, Lotus Petal 2); the existing "builds ok with no hidden answers" test covers it.

---

### Task 1: Drill s13

**Files:**
- Modify: `src/scenarios/starter.ts` (append s13; header comment "Twelve" → "Thirteen")
- Modify: `tests/engine.lines.test.ts` (negative test)
- Modify: any test or copy that hard-codes 12 drills

- [ ] **Step 1: Write the failing negative test** in `tests/engine.lines.test.ts`:

```ts
test('without a sorcery in the graveyard, Flow State takes one card and the s13 line fails', () => {
  const t = STARTER_SCENARIOS.find((x) => x.id === 's13')!;
  const noSorcery = { ...t, graveyard: t.graveyard.filter((n) => n !== 'Thoughtseize') };
  expect(() => playLine(noSorcery, t.references[0]!.play!)).toThrow('Pick between 1 and 1');
});
```

- [ ] **Step 2: Run** `npx vitest run tests/engine.lines.test.ts`. Expected: FAIL (s13 not found).

- [ ] **Step 3: Add s13** to `STARTER_SCENARIOS`, with the board and the model answer from the spec. Play line:
  `pile Thassa's Oracle|Street Wraith|Force of Will|Brainstorm|Daze`, `cast Flow State`, `resolve`, `choose Thassa's Oracle|Street Wraith`, `cycle Street Wraith`, `resolve`, `sac Lotus Petal U`, `cast Thassa's Oracle`, `resolve`, `resolve`.

- [ ] **Step 4: Run** `npm test`. Expected: all pass, including s13 in the per-drill suites; update tests that hard-code 12 drills to 13.

- [ ] **Step 5: Verify** `npm run typecheck && npm run build && npm run e2e`. Expected: clean, `smoke: ok`, `names: ok`.

- [ ] **Step 6: Commit** `feat: add drill s13, Flow State's bonus`.

## Rulings
- Task 1: Ruling: the spec's line could not win, because Doomsday exiles the graveyard, so the
  Thoughtseize never counts. Ponder is added to the hand and the second Lotus Petal to the pile
  (difficulty 3); the negative test becomes "Flow State cast before Ponder takes one card". Cost
  if wrong: the drill teaches a different line than the user approved; the user is asked before
  merge.
- Task 1: Ruling: s13 matched no drill group and fell into "Your drills". The "Brainstorm"
  group becomes "Brainstorm and Flow State" and takes the `flow state` tag. Cost if wrong: a
  group name the user may want different.
