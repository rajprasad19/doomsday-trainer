# Doomsday Trainer: playmat redesign

Status: for review. The user chose the playmat (2B), tap to play (drag later), guided effects, approach 1 (extend v1) and an opponent that plays itself (B).
Builds on: `2026-12-09-doomsday-trainer-design.md` (v1). Mockups: https://claude.ai/artifact/Mn29J6ZH17UyNY19ZQRZHG

## Why

Playing v1 on a phone, it isn't clear what's going on. The home screen has no starting point. The drill is an empty sandbox: six zones, twelve mana buttons, and no word on which step you're on or what winning means. Cards are plain name buttons, and nothing happens unless you move every card yourself.

The user chose the **playmat** direction (2B in the mockups) because **it feels like a real game**. That's the test for every decision below: a drill should feel like sitting at a table and playing Magic, with the app saying what to do next.

## Goals

1. **Home has one obvious next step:** a "Next drill" card with Start, progress (N of 12), and All drills grouped by what they teach.
2. **The drill is a playmat:**
   - an opponent strip, the stack, your battlefield, the library deck with its count, graveyard and exile piles, life, storm and pool, and your hand fanned along the bottom;
   - cards drawn as tiles showing cost and type, with tapped cards turned sideways.
3. **A banner always says what to do next,** in plain words, from the goal through to the win.
4. **Tap to play:** tapping a card lifts it and offers its main move as one big button ("Cast", "Cycle", "Play land", "Tap for B", "Crack for BBB"), with every other move under "More". Moves animate: the card slides to its new zone.
5. **Casting pays the cost:**
   - mana in your pool goes first, then untapped lands that can pay;
   - if you can't pay, the app says so and offers "Cast anyway".
6. **Spells resolve for you (guided effects)** for the cards that show up in Doomsday piles; listed below. When a card needs a decision (which card to keep, which two to put back), the app pauses and asks.
7. **Thassa's Oracle has its real trigger.** The trigger goes on the stack. When it resolves, you win if your devotion to blue is at least the number of cards in your library. Otherwise you look at that many cards from the top and put them back in any order.
8. **The game knows when it's over:**
   - You win when the Oracle trigger succeeds.
   - You lose if you draw from an empty library or drop to 0 life.
   - Either way, Check comes next.
9. **The pile builder and Check are their own screens,** reached from the table:
   - The pile builder groups your cards by job: wins, draw and cycle, mana, everything else.
   - Check puts your pile next to the reference answer, then shows why it works, the line (collapsed), your grade, the flag, and "Next drill".

## Non-goals

- **Dragging cards.** That comes later; this design keeps a seam for it (one `playCard(id, move)` entry point that a drag can call).
- **Full Magic rules:** priority passing, layers, every trigger, state-based actions beyond win and loss.
- **An opponent that thinks for itself.** It follows the fixed rules below and nothing else; a switch to play the opponent yourself can come later.
- **Whole turns from an opening seven (v2)** and **automatic pile checking (v3).** The effect scripts here are built so v3 can reuse them.
- **Guided effects for every card.** Cards outside the list below resolve by hand: the card goes to the graveyard and the banner shows its text.

## Anti-goals

- **An effect that does something the real card doesn't.** A wrong rule teaches wrong piles, which is worse than doing it by hand. Every scripted card has a test against its Oracle text.
- **A sandbox that traps you.** Every card keeps "More moves" (all of v1's zone moves). Undo works mid-resolution, one choice at a time. "Cast anyway" always exists.
- **A table that doesn't fit at 360px,** or that needs sideways scrolling.

## Constraints (unchanged from v1)

- **One self-contained HTML file.** No outside requests or fonts. No alert, confirm, prompt or downloads. Only plain `#name` hashes.
- **TypeScript (strict) and Vitest,** with the jsdom UI tests and the Playwright smoke test at 390 and 360px.
- **Saved data must still load.** The localStorage keys (`dt.v1.*`) for lists, grades, flags and custom drills stay the same.
- **Light and dark themes.** The playmat itself is dark felt in both, and everything around it follows the theme.
- **44px tap targets** and visible focus. Card tiles are buttons with labels such as "Underground Sea, tapped".

## Approaches considered

1. **Extend v1 (chosen).** Keep the state, reducer, history, decklists and tests. Add:
   - effect scripts that pause for choices, run through the reducer so Undo works;
   - the Oracle trigger;
   - mana payment;
   - a rebuilt drill screen, with slide animation done by noting each card's position before a redraw and animating it to the new one.
   This changes the least to get a working table. The risk is that the animation layer glitches.
2. **Same engine, with the screens rebuilt in Preact** (a 4 KB React-like library). Its keyed components make animation easier, but it means rewriting every screen and its tests and adding the project's first dependency.
3. **Rejected:**
   - a full rules engine, which is far more than practice needs;
   - effects hand-coded per card, which v3 couldn't reuse.

## Design

### Engine

- **Stack items are cards or triggers.** A stack entry is `{ kind: 'card', id }`, `{ kind: 'trigger', source, effect }` or `{ kind: 'opponent', name, target }` (opponent spells; see the open question).
- **Scripts.** `CardDef.effect` (reserved in v1) holds a script: a list of small steps such as:
  - `draw n`, `lookTop n`, `surveil n`, `putBack n`, `loseLife n`, `addMana`;
  - `search(filter, to)`, `counter(target)`, `discardHand`, `mill n`, `chooseName`;
  - `if(condition)`.
  A step that needs a decision sets `state.pending = { prompt, options, min, max }`, and the reducer stops.
- **New actions:**
  - `cast(id, payment?)` pays the cost, puts the card on the stack and adds 1 to storm.
  - `activate(id, ability)` handles cycling, mana abilities, cracking a fetch, and Lotus Petal or LED.
  - `resolveTop` runs the top item's script until it finishes or needs a choice.
  - `choose(answer)` carries on from that choice.
  - `startTurn` untaps, empties the pool and draws.
  All state stays serializable, so v1's history gives Undo and Reset for free.
- **Costs** come from `CardDef.cost`.
  - Generic, coloured and Phyrexian costs are parsed.
  - Alternative costs are offered as separate main moves:
    - Force of Will: exile a blue card and pay 1 life;
    - Daze: return an Island;
    - Pact of Negation: free, with its upkeep payment noted;
    - Deep Analysis flashback.
  - Auto-pay uses the pool first, then taps lands that make the needed colour, single-colour lands before duals. It never sacrifices Lotus Petal or LED on its own; it asks.
- **Devotion** to blue counts the {U} symbols in the costs of your permanents. It's shown next to the library count whenever an Oracle is in hand or on the stack.
- **Timing.** A sorcery cast at the opponent's end step gets a warning and "Cast anyway". The game isn't strict about it.
- **Win and loss** are checked after every action.

### Cards with guided effects

Each needs a test against its Oracle text. Effects are written from the card text already in `data.ts`.

- **Engine:** Doomsday (opens the pile builder, then runs v1's lock-in), Thassa's Oracle (trigger).
- **Draw and look:**
  - Brainstorm: draw 3, put back 2 in an order you choose.
  - Ponder: look at the top 3, reorder them or shuffle, then draw.
  - Preordain: scry 2, draw.
  - Consider: surveil 1, draw.
  - Opt: scry 1, draw.
  - Gitaxian Probe: Phyrexian cost; draw; the opponent's hand is shown as their interactions.
  - Night's Whisper: draw 2, lose 2 life.
  - Predict: name a card, mill 1, draw 2 if you named it, otherwise draw 1.
  - Ideas Unbound: draw 3, with a reminder to discard 3 at end of turn.
  - Deep Analysis: draw 2; flashback costs 1U and 3 life.
- **Free draws:**
  - Street Wraith: cycling costs 2 life.
  - Edge of Autumn: cycling costs sacrificing a land. Cast normally, it finds a basic land if you control four or fewer lands.
- **Tutor:** Personal Tutor finds a sorcery and puts it on top of your library.
- **Mana:**
  - Dark Ritual adds BBB.
  - Cabal Ritual adds BBB, or BBBBB with threshold (seven or more cards in your graveyard).
  - Lotus Petal: sacrifice for one mana of any colour.
  - Lion's Eye Diamond: discard your hand and sacrifice it for three mana of one colour. The coach hints to crack it while a draw or cycle is on the stack.
- **Protection:** Force of Will, Daze and Pact of Negation counter a target spell, which can be an opponent spell on the stack.
- **Discard:** Duress and Thoughtseize take one of the opponent's interactions from them.
- **Lands:**
  - basics and duals tap for their colours;
  - fetchlands cost 1 life and a sacrifice to search for a matching land;
  - Cavern of Souls taps for C, or for any colour when casting a creature, and makes that creature uncounterable;
  - Undercity Sewers taps for U or B and enters tapped.

### Banner (the coach)

The banner always shows one sentence, taken from the first rule that matches the current state:

1. **A pending choice:** the prompt itself, for example "Consider: Street Wraith is on top. Keep it, or put it in the graveyard?"
2. **Doomsday on the stack, pile not locked:** "Goal: win with Thassa's Oracle. Resolve Doomsday and build your pile."
3. **Pile locked, opponent's end step:** "Start your turn: untap, then draw." (button: Start my turn)
4. **Oracle castable and library ≤ devotion:** "Cast Thassa's Oracle to win."
5. **Otherwise:** "Library N · devotion D. Get N down to D or less."
6. **Won or lost:** "You won." or "You lost: you drew from an empty library." (button: Check)

The banner gets each drill's goal and the drill's opponent from the template. The drill's own brief is still one tap away under the title.

### Screens

- **`#home`:**
  - a Next drill card (the first drill with no grade, then the first marked Missed, else drill 1);
  - progress;
  - All drills and Random spot buttons;
  - the deck line with Change.
- **`#drills`:** grouped by tag (Basics, Brainstorm, Mana and life, Against interaction), each drill showing its grade, flag and "needs cards" mark. Import and Copy as JSON move into a menu.
- **`#spot`:** v1's random-spot controls.
- **`#lists`:** unchanged from v1.
- **`#drill`:** the playmat, with an Undo button, one context button (Resolve, Start my turn, Draw or Check) and a More menu (Reset, adjust life and storm, add mana by hand). The pile builder and Check are views inside the drill, so Back returns to the table.
- **Animation:** a card that moves slides from its old position to its new one in about 180ms, matched by its id. There's none when the system asks for reduced motion.

### Testing

- **One test per scripted card,** checking its effect and its choices against its Oracle text.
- **Payment:** auto-pay (pool first, which lands it taps, never sacrificing on its own), "can't pay" leading to "Cast anyway", and alternative costs.
- **Oracle trigger:** it wins exactly when devotion is at least the library size, Stifle removes it, and a perfect pile (library 0) still wins when Oracle is removed in response.
- **The 12 reference lines become tests.** Each one is written as the player's actions and must end in a win. That checks my reference answers mechanically, so any that fail get fixed, not the test.
- **UI tests (jsdom):** the banner text at each step, a card's main move, a pending choice, Undo in the middle of a resolution, and Next drill.
- **Smoke test:** play drill 1 by tapping, at 390 and 360px.

## Opponent (plays itself)

The user chose an opponent that plays itself, ruthlessly, by fixed rules, so each drill tests your pile honestly instead of trusting you to test yourself.

- **Their hand.** The drill's interactions are the cards in the opponent's hand, shown face up in the opponent strip. "No interaction" means an empty hand. Each card is used once. Duress and Thoughtseize take one, and it can't be used after that.
- **Responses.** A response goes on the stack as an opponent spell, and the banner announces it: "Opponent casts Force of Will on Thassa's Oracle. Respond, or Resolve." You can counter it with your own Force of Will, Daze or Pact of Negation, or let it resolve. Undo rewinds to before your spell, so you can try another line.
- **The rules,** each firing at the first moment it applies. If two apply at once, the one higher in this list goes first:
  1. **Discard:** at the start of the drill, they take Thassa's Oracle from your hand, or failing that Force of Will, Daze or Pact of Negation. If you hold none of those, they take nothing.
  2. **Surgical Extraction:** when Doomsday reaches your graveyard after resolving, they exile it with Surgical. Every other Doomsday in your hand and library is exiled too, and you shuffle your library, which breaks a pile whose order matters.
  3. **Mindbreak Trap:** when you cast your third spell this turn (cycling and other abilities don't count), they cast it for free and exile every spell of yours on the stack. The count resets when your turn starts.
  4. **Force of Will:** they counter Thassa's Oracle when it's cast.
  5. **Counterspell:** the same as Force of Will, with a note that they have two lands untapped.
  6. **Daze:** they Daze the first spell you cast that you couldn't pay one more mana for at that moment, or failing that Thassa's Oracle. When their Daze resolves, the app asks "Pay {1}?" and uses auto-pay. If you can't pay, your spell is countered.
  7. **Stifle:** they counter the Oracle's trigger.
  8. **Instant removal:** they remove Thassa's Oracle in response to its trigger, so your devotion drops to what's left.
- **Cavern of Souls:** an Oracle cast with Cavern mana can't be countered, so rules 4 to 6 skip it.
- **Testing:** one test per rule. The 12 reference lines, written as your actions, must win against these rules exactly as written. A line that only wins against a kinder opponent is wrong, and the answer gets fixed, not the rule.
- **Reference answers say how they meet each rule.** Several already do. Any that hedge ("if they Daze it") become specific.

## Builder's calls (mine, correct any)

- Felt colour, tile size, how much the hand fans, animation timing.
- Drill groups come from the existing tags.
- Ponder's shuffle uses the drill's seed, so Undo and Reset replay it the same way.
- Predict names a card from a list of the names in your deck.
- Ideas Unbound's end-of-turn discard is a reminder, not enforced: drills end before then.
- Jace, Wielder of Mysteries and any other card without a script resolve by hand.
- The opponent's rules above, including the discard priority (Oracle, then protection) and the order when two rules apply at once.
- Random spots use the same opponent: the interactions you pick are their hand.
- New branch `feat/playmat`, cut from `feat/v1` (PR #1 isn't merged yet).
