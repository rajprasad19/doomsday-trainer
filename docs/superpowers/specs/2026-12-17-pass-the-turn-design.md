# Pass the turn instead of an end-step Doomsday

## Why
Doomsday is a sorcery. The card data listed it as an Instant, so six drills (s01, s07, s08, s09, s10, s12) and Random spot's "Opponent's end step" option start with Doomsday on the stack during the opponent's turn. That can't happen in a real game. The real version of these drills is a **pass-the-turn** line: you resolve Doomsday on your own turn, pass, and use your next draw. The wiki's pass-the-turn walkthroughs open with "Resolve Doomsday, Pass the Turn", and the app already links that page for these drills.

The trainer should only show games that could happen, and these drills should teach the real decision a pass-the-turn line asks for: what to do before passing, what to do on the opponent's turn, and what to keep for your untap and draw.

## Goals
- Doomsday's type is Sorcery. The engine then refuses to cast it on the opponent's turn, like every other sorcery.
- The six drills start in your main phase with Doomsday on the stack. After you lock in the pile you may keep playing, then **Pass the turn**. On the opponent's turn you may cast instants. **Start my turn** untaps and draws, as it does now.
- Random spot can deal either kind of drill.

## Non-goals
- No model of the opponent's turn beyond what drills already do. The opponent doesn't attack, play lands or draw answers; they only use the interaction shown. Each brief says so.
- No new drills.
- No change to how the main-phase drills work.

## Anti-goals
- Passing must not become a free extra turn in drills meant to be won this turn. With an opponent who does nothing, passing would give every drill a free untap and draw.
- Old saved progress and custom drills must not break.

## Approaches
1. **Full pass-the-turn (chosen by you).** A per-drill "you may pass the turn once". After lock-in you can still act at sorcery speed, then pass, act at instant speed on their turn, then untap and draw. Faithful to the game. Costs a new action and re-traced answer lines for six drills.
2. **Forced pass.** Locking in passes the turn automatically. Cheap, but it removes a legal choice: a player who sees a better play before passing can't make it.
3. **Change the wording only.** Rejected: Doomsday would still be on the stack during the opponent's turn.

## Design

### Card data
`src/cards/data.ts`: Doomsday's types become `['Sorcery']`. I checked every other card's type and found nothing else wrong; Flow State was confirmed as a Sorcery.

### State and actions
- `GameState` gets `canPass?: boolean`. A missing value counts as false, so saved games keep working.
- New action `passTurn`. It is allowed only when `canPass` is true, the step is `main`, the pile is locked, the stack is empty and nothing is pending. It:
  - empties the mana pool;
  - sets storm (spells this turn) to 0;
  - sets `step` to `'oppEnd'`, which now means "the opponent's turn: you can act at instant speed" (the name stays, to avoid churn);
  - sets `canPass` to false, because you pass once;
  - logs "You pass the turn. The opponent does nothing but hold their interaction."
- `startTurn` stays as it is (untap, empty mana, storm 0, step `main`, draw one). It also removes the "Land drop used this turn." note, since it's a new turn.
- Undo works as it does for every other action.

### Scenario templates
- New optional field `passTurn?: boolean`. `buildFromTemplate` copies it to `canPass`.
- Templates may still say `step: 'oppEnd'`, for old custom drills. They are read as `step: 'main'` with `passTurn: true`. Every built-in drill uses `step: 'main'`.

### The six drills
- Each changes to `step: 'main'` and `passTurn: true`.
- Their tag `end step` becomes `pass the turn`. `drills.ts` (the Basics group) and `links.ts` (the pass-the-turn wiki link) switch to the new tag.
- s01 is retitled "Pass the turn, untap and draw".
- The shared opening becomes: "You cast Doomsday in your main phase. Resolve it, build the pile, then pass the turn. On their turn the opponent only uses what's shown. Then untap and draw."
- Storm stays as given (it counts spells cast this turn), so s10's Mindbreak Trap now threatens a third spell before you pass, and resets afterwards.
- Every reference line gains a `passTurn` step before `startTurn`, and its written line gains "Pass the turn." Each one is replayed by the existing line tests. Any reference that no longer wins gets traced again by hand and fixed, and the PR lists which ones changed.

### Banner and buttons
- After lock-in, while you can pass, the stack is empty and the Oracle can't win yet, the banner reads: "Keep playing, or pass the turn. On their turn you can still cast instants; then you untap and draw." Its button is **Pass the turn**.
- If the Oracle can win now, the banner says so as it does today.
- Pass the turn is also listed in the More menu while it is allowed.
- Once you've passed, the existing "Start your turn: untap, then draw." banner and **Start my turn** button take over.
- The goal line of a drill that can't pass reads "win this turn with Thassa's Oracle", so the two kinds read differently.

### Random spot
- The step choice "Your main phase / Opponent's end step / Random" becomes "Win this turn / May pass the turn / Random".
- Every spot starts in your main phase with Doomsday in hand.
- "May pass the turn" sets `canPass`.

### Tests
- Engine:
  - Doomsday can't be cast at `oppEnd`.
  - `passTurn` is refused before lock-in, with something on the stack, after you've already passed, and when `canPass` is false.
  - `passTurn` resets storm and mana and moves to `oppEnd`.
  - A sorcery is refused after passing; an instant is allowed.
- Coach: the pass banner and button appear only when allowed.
- Templates: a template with `oppEnd` maps to `main` plus `passTurn`. The built-in drills have no `oppEnd`.
- Random: both spot kinds can be dealt, and Doomsday can be cast in each.
- The existing reference-line replays cover the six drills.
- e2e: play s01 through Pass the turn → Start my turn → win.

## Left to the builder
- The exact wording of the log line and of the More-menu label.
- Whether the "this turn" goal wording needs its own banner test.
