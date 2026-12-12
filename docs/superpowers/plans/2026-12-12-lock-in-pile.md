# Lock in pile within reach: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Lock in pile is in view at 5/5 on any phone, the full pile hides the dead pool, and the builder gives its instruction once.

**Architecture:** `renderPileBuilder` swaps the pool for a swap line when the pile is full, drops its heading and five-card hint, and puts the Lock in row in a `.lock-row` that CSS pins to the bottom of the sheet.

**Tech Stack:** TypeScript, Vitest + jsdom, Playwright e2e.

**Spec:** `docs/superpowers/specs/2026-12-12-lock-in-pile-design.md`

## Global Constraints
- Swap line, exactly: "All N picked. Tap ✕ on a card to swap it." (N = `need`).
- The "Only N card(s) left to choose from: they all go in the pile." hint stays when `need < 5`.
- The sheet keeps `aria-label="Build your pile"`. The banner text is unchanged.

## Review Focus
1. Removing a card at 5/5 must bring the pool back (Task 1).
2. A small pool (`need < 5`) still collapses once every card is picked (Task 1).
3. The pinned row must not hide a chip for good: the last chip can still be scrolled into view and tapped (Task 2, e2e).

---

### Task 1: Builder markup
**Files:** `src/ui/pileBuilder.ts`, `tests/ui.pileBuilder.test.ts` (new), `tests/ui.drill.test.ts` (three assertions)
- [ ] Tests, calling `renderPileBuilder` on a jsdom host:
  - at 5/5 there is no `.pool`, the swap line shows, and Lock in is enabled;
  - after ✕ the pool is back;
  - no `h2` and no "Card 1 is the top" at five;
  - with three cards, the "Only 3 cards left" hint shows, and at 3/3 the swap line reads "All 3 picked…";
  - the Lock in button is inside `.lock-row`.
- [ ] Update `ui.drill` lines that read "Build your pile" in `.choice` (use the banner and the `aria-label`), and the Ponder-disabled assertion (no pool at 5/5).
- [ ] Fail, implement, pass, commit.

### Task 2: Pin and e2e
**Files:** `src/ui/styles.css`, `e2e/play.mjs`
- [ ] `.pile-builder .lock-row { position: sticky; bottom: 0; background: var(--panel); }`, plus a little padding.
- [ ] e2e at 390 × 844, 360 × 844 and 360 × 640:
  - Lock in fully inside the viewport at 0/5 and at 5/5, with the sheet unscrolled;
  - no pool chip at 5/5;
  - the last pool chip can be scrolled into view above the pinned row and tapped.
- [ ] Watch it fail on the current CSS, then pass. Run the full test suite, typecheck, build and e2e. Commit.

## Rulings made while building
- The pile heading reads "Pile 0/5, top card first", not "Pile 0/5" as the spec said. At 360 × 640
  the sheet covers the banner: it hides "first." in s13, and the whole banner in s15, whose title
  wraps to two lines. With the sheet's hint gone, nothing on screen said which end of the list
  is the top. Three words on the list's own heading restore that without repeating the whole
  instruction. Cost if wrong: a short repeat of the banner on tall screens.
- The pinned row uses `bottom: -12px` with a matching negative margin, so it sits flush with the
  sheet's bottom edge instead of 12 px above it with chips showing underneath.
- Final review: a self-review, since no reviewer agent was asked for.
