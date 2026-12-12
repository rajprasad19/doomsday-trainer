# Lock in pile within reach: design

Asked for by the user on 2026-12-12: "collapse the pool with the pinned button, and trim the
repeated text". This is a small change.

## Intent
In the phone-sized playthrough, "Lock in pile" sat about 700 px below what you could see once the
pile was full. The builder sheet scrolls inside itself, and the button comes after the whole card
pool, about 30 chips that are all disabled once you have five. The same screen also gives its
instruction three times: in the banner, the sheet heading and the hint.

## Goals
- At 5/5, Lock in is in view without scrolling, on any phone down to 360 × 640.
- No dead chips to scroll past once the pile is full.
- The instruction is given once.

## Non-goals
- Other choice sheets that repeat the banner (Ponder, Flow State and the rest). That's the
  separate "duplicate text" item.
- Changing how you pick, order or remove cards.

## Approaches
- **Collapse the pool at 5/5, and pin the button row to the bottom of the sheet (chosen).**
  Collapsing removes the noise at the moment you lock in. The pin covers short screens where the
  pile and the button still overflow the sheet.
- Pin the button only: rejected. The dead chips stay, and you still scroll past them to check
  your pile.
- Move Lock in into the bottom bar: rejected. The builder redraws only itself, so the bar can't
  see your picks without new wiring. It would also leave a disabled purple button in the bar
  while you build.

## Design (all in `src/ui/pileBuilder.ts` and `styles.css`)
1. **Collapse.** When `picked.length === need`, "Your cards" and its groups are replaced by one
   line: "All 5 picked. Tap ✕ on a card to swap it." (it uses `need` for the number). Removing a
   card brings the pool back. ↑/↓ reordering is unchanged.
2. **Pin.** The row holding "Lock in pile" sticks to the bottom of the sheet's scroll area
   (`position: sticky; bottom: 0`), with the sheet's background behind it so chips don't show
   through. While you build, it stays disabled and covers the bottom few chips until you scroll
   to them. You chose that trade-off.
3. **Trim.** The banner keeps the instruction ("Build your pile: pick 5 cards from your library
   and graveyard, top card first."). The sheet loses its "Build your pile" heading and the
   "Pick five cards… Card 1 is the top of your library." hint. The sheet then opens on "Pile 0/5".
   - The hint stays when fewer than five cards are left ("Only 3 cards left to choose from: they
     all go in the pile."), because that adds information.
   - The sheet keeps `aria-label="Build your pile"` for screen readers.
   - "Tap a card name to add it." in the empty pile stays. It's an empty-state line, not a repeat.

## Tests to pin
- UI:
  - at 5/5 the pool is gone, the swap line shows, and Lock in is enabled;
  - after ✕ the pool is back;
  - no "Build your pile" heading or "Card 1 is the top" hint at five;
  - the "Only N cards left" hint still shows when the pool is small.
- The two existing tests that look for "Build your pile" inside the sheet switch to checking the
  banner and the sheet's `aria-label`.
- e2e at 390 × 844, 360 × 844 and 360 × 640:
  - Lock in is fully inside the viewport, without scrolling, both at 0/5 and at 5/5;
  - no pool chip is in the sheet at 5/5.

## Calls I made (check these)
- The swap line's wording.
- The banner is the one place the instruction lives. It sits above the sheet and stays visible
  at 390 and 360.
- The "Only N cards left" hint is kept.
