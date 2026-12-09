# Doomsday Trainer: design

Date: 2026-12-09 · Status: approved 2026-12-09

## Intent

A practice tool for **Legacy Doomsday**. The hard skill in the deck is building the
five-card pile after Doomsday resolves: given your hand, mana, life, storm count and
what the opponent can do, which five cards, in what order, actually win. The tool
gives fast, repeatable reps on that decision, and later on whole turns.

## Phases

1. **v1 (this build): decklists + pile drills, self-checked.** Pick or paste a
   decklist. A scenario is dealt from it: one of the hand-written ones, or a
   random spot. You build the pile, play it out by hand in a sandbox, then compare
   with reference answers where they exist, and grade yourself.
2. **v2: whole turns.** Deal an opening seven from the active decklist; mulligan,
   play turns, cast Doomsday, build the pile, all in the same sandbox.
3. **v3: automatic checking.** The app plays your pile out under the rules and says
   whether it wins against the scenario's interaction.

v1 is built so v2 and v3 add to it instead of replacing it (see Architecture).

## Goals (v1)

- **Any decklist works.** Paste a list in the usual text format (`4 Dark Ritual`,
  with an optional `Sideboard` section, as MTGO and Moxfield export it). Save
  several lists in the browser, choose the active one, copy a list back out. A
  default Legacy Doomsday list ships with the app.
- A drill takes under a minute: read the scenario, build the pile, check it.
- Each scenario shows everything that decides the pile: hand, battlefield (lands,
  tapped/untapped, Lotus Petal, LED), floating mana, life, storm count, graveyard,
  turn and step (your main phase vs. opponent's end step, which decides whether
  you draw), and the opponent's known interaction.
- Pile builder: the search pool is **library + graveyard**, as Doomsday reads.
  Pick five, order them top to bottom, lock in. Locking in exiles the rest and
  halves your life, rounded up.
- Sandbox play-out: draw, cast/play, move cards between zones, adjust life, mana
  and storm, with undo and reset. Nothing is enforced; you are the judge.
- Reference answers: one or more winning piles per hand-written scenario, each
  with a step-by-step line and a one-line "why", shown after you lock in.
- **Scenarios with any list.** A hand-written scenario fixes the hand, board,
  graveyard, life, storm and interaction; its library is the active list minus
  those cards. If the list lacks a card the scenario needs in hand or play, the
  scenario is marked unavailable for that list. A reference pile that uses a card
  missing from the pool is hidden, with a note saying why.
- **Random spots.** "Deal a random spot" builds a scenario from the active list:
  a random hand containing Doomsday and the mana to cast it, lands in play, a
  random step (your main phase or opponent's end step), life and storm, and the
  opponent's interaction chosen from a menu or at random. No reference answer;
  you check it yourself. This is what makes any list playable from day one.
- Self-grade (got it / close / missed), saved in the browser; filter to
  "missed" for review.
- Works on a phone: tap-driven, no drag-only interactions.

## Non-goals (v1)

- No rules enforcement or automatic win check (that's v3).
- No opponent AI; the opponent's interaction is described in the scenario, not
  played.
- No card images; text cards only (keeps the page self-contained, no external
  requests).
- No accounts or syncing; lists and progress live in the browser's local storage.
- No full card database; cards outside the bundled set are name-only (see below).

## Anti-goals

- **Wrong reference answers.** A trainer that teaches a losing pile as correct is
  worse than none. Every reference line is written out step by step so it can be
  checked, and scenarios can be flagged as suspect.
- A v1 architecture that has to be thrown away to add the checker.

## Constraints

- Legacy legality as of Dec 2026: Doomsday and Thassa's Oracle are legal.
- Source lives in a GitHub repository (this container is temporary); the design
  doc moves to `docs/superpowers/specs/2026-12-09-doomsday-trainer-design.md`
  there. The built single HTML page is published as a private Claude artifact to
  play on.
- Card text must match current Oracle wording. Thassa's Oracle and Doomsday
  especially decide whether a pile wins.

## Approaches considered

1. **One plain HTML page, untyped JS.** Fastest start, but the v3 rules engine
   would be fragile without types.
2. **TypeScript project bundled into one HTML page.** Same page for the user;
   typed modules underneath. **Chosen**: it gives the checker a solid foundation
   for little extra up-front cost.
3. **Python command-line tool.** Easiest engine, poor practice experience. Ruled out.

## Architecture

- **Card data** (`src/cards.ts`): name, cost, types, Oracle text, tags (cantrip,
  mana, win-con, free). Typed, and a v3 `effect` field is reserved but unused in v1.
- **Game state** (`src/state.ts`): one plain serializable object. Zones (hand,
  battlefield, graveyard, library ordered, exile), life, mana pool, storm count,
  turn/step, and opponent-interaction notes.
- **Actions** (`src/actions.ts`): a pure reducer, `(state, action) → state`.
  v1 actions are "free" moves (move card, draw, adjust counter); undo is a
  history stack of states. v3 adds rule-checked actions plus a search over them,
  reusing the same state and cards.
- **Decklists** (`src/decklist.ts`): parse the text format, resolve names
  against card data (case- and punctuation-insensitive, split cards by front
  name), report unknown names and count errors.
- **Scenarios** (`src/scenarios/*.ts`): hand-written templates (hand, board,
  graveyard, counters, interaction, reference piles). A pure function builds the
  starting state from a template plus the active list. A second function builds a
  random spot from the list and a seeded random generator, so a spot can be
  replayed or shared by its seed.
- **UI** (`src/ui/`): vanilla TypeScript and DOM, no framework. Three screens:
  scenario list → scenario (state + pile builder) → play-out sandbox with reveal.
- **Build**: Vite + `vite-plugin-singlefile` → one `index.html`. Vitest for tests.

## Starter scenarios (v1)

About 12 hand-written scenarios, ranging from easy to hard, covering:

- main-phase Doomsday with mana left vs. end-step Doomsday (you untap and draw)
- Oracle in hand vs. Oracle in the pile
- opponent shows Force of Will; opponent shows Daze (you need spare mana)
- low life (Doomsday's halving plus Street Wraith's 2 life)
- Lion's Eye Diamond and Lotus Petal mana in the pile
- Stifle / Surgical Extraction on the Oracle; Mindbreak Trap and storm count

## Tests

- Reducer: each action and undo behave as specified.
- Scenario validation: every reference pile has exactly five cards (or fewer if
  the pool is smaller), uses only cards in that scenario's library + graveyard,
  and every card name exists in the card data.
- Lock-in: rest of pool exiled, life halved rounded up.
- Decklist parsing: counts, sideboard section, blank lines and comments,
  unknown cards, near-miss names.
- Scenario + list: library = list minus fixed cards; unavailable scenarios and
  hidden references are detected; random spots are reproducible from the seed and
  always contain Doomsday plus enough mana to cast it.
- Win correctness of reference piles can't be tested until v3; each one is
  hand-traced, and that's why the lines are written out.

## Builder's calls (correct me if any is wrong)

- Text-only cards; no Scryfall images.
- Card text: a bundled set of about 150 cards (the default list, common Doomsday
  flex and sideboard cards, common Legacy interaction), written by hand and
  checked against current Oracle wording. Scryfall is blocked from the build
  container and the published page can't reach other sites, so it can't be
  fetched. Any other card in a pasted list works by name, shows a "no card text"
  badge, and lets you type its text in, saved with the list.
- Custom scenarios in v1: import/export as JSON. A visual "save this sandbox as a
  scenario" editor comes later.
- Reference answers: written and hand-traced by the builder; the user reviews
  them. Each scenario has a "flag as wrong" button; flags are saved locally and
  shown on the scenario list, and a flagged scenario's references carry a
  warning until the flag is cleared.
- Lists, custom card text and grades live in the browser's local storage only;
  lists can be copied out as text to keep them safe.
- The repo gets a README (what it is, how to run and build) and a GitHub
  Actions workflow that runs type-check and tests on every push.
