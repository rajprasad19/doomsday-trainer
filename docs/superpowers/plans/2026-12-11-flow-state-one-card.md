# Flow State, One Card Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add drill s14 "Flow State, one card".

**Architecture:** Append one `ScenarioTemplate` to `STARTER_SCENARIOS` in `src/scenarios/starter.ts`; the per-drill suites cover it. Two negative tests go in `tests/engine.lines.test.ts`.

**Tech Stack:** TypeScript, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-11-flow-state-one-card-design.md`

## Global Constraints
- id `s14`, title `Flow State, one card`, difficulty 2, tags `['main phase', 'flow state']`, step `main`, interaction `['none']`, life 20, storm 3.
- Board, pile and line exactly as in the spec.

## Review Focus
- The drill count is pinned at 13 in `tests/starter.test.ts` and `tests/ui.home.test.ts`; it becomes 14.
- s14 joins the "Brainstorm and Flow State" group after s03 and s13.
- The stock list holds every card used: Street Wraith 2 of 3, Lotus Petal 2 of 2.

---

### Task 1: Drill s14

**Files:** Modify `src/scenarios/starter.ts`, `tests/engine.lines.test.ts`, `tests/starter.test.ts`, `tests/ui.home.test.ts`.

- [ ] **Step 1: Write the failing tests** in `tests/engine.lines.test.ts`:
  - `s14: planning to take Oracle and Wraith together fails, Flow State takes one card`: the pile line, then `cast Flow State`, `resolve`, `choose Thassa's Oracle|Street Wraith`, which throws `Pick between 1 and 1`.
  - `s14: without Flow State, cycling both Wraiths to the Oracle does not win`: the outcome is not `won`.
  - Counts 13 → 14; the group test expects `['s03', 's13', 's14']`.
- [ ] **Step 2: Run** `npm test`. Expected: FAIL (s14 missing).
- [ ] **Step 3: Add s14** per the spec. Play line: `pile Thassa's Oracle|Brainstorm|Daze|Street Wraith|Force of Will`, `cast Flow State`, `resolve`, `choose Thassa's Oracle`, `choose Brainstorm|Daze`, `cycle Street Wraith`, `resolve`, `cycle Street Wraith`, `resolve`, `sac Lotus Petal U`, `sac Lotus Petal U`, `cast Thassa's Oracle`, `resolve`, `resolve`.
- [ ] **Step 4: Run** `npm test && npm run typecheck && npm run build && npm run e2e`. Expected: all pass.
- [ ] **Step 5: Commit** `feat: add drill s14, Flow State, one card`.
