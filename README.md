# Doomsday Trainer

A practice tool for **Legacy Doomsday**. Pick or paste a decklist, take one of the
hand-written drills or deal a random spot, build the five-card Doomsday pile, play
it out in a sandbox, and compare it with reference answers.

**Play it:** https://claude.ai/artifact/UPwvmzFMT6e6E75ojLFMGn (a private Claude artifact; the
owner can share it from that page). Or build it and open `dist/index.html` from disk.

## How a drill works

1. Read the spot: your hand, permanents, life, storm and what the opponent has shown.
2. Press **Resolve Doomsday** and pick the five cards, top of the library first.
3. **Lock in pile**: everything else in your library and graveyard is exiled and you lose half your life.
4. Play the turn out by hand with Draw, the card menus, the counters and Undo.
5. **Show answers**, compare, and grade yourself. If a reference answer looks wrong, **Flag as wrong**.

Paste any decklist (MTGO, Moxfield or Arena export) under **Manage lists**: drills that need cards
your list lacks are marked, and random spots are dealt from your list.

The theory behind the piles is on the [Doomsday Wiki](https://ddft.wiki/). This project links to it
and doesn't copy its text (the wiki's content is CC BY-NC-ND 4.0).

- Design: [docs/superpowers/specs/2026-12-09-doomsday-trainer-design.md](docs/superpowers/specs/2026-12-09-doomsday-trainer-design.md)
- Plan: [docs/superpowers/plans/2026-12-09-doomsday-trainer-v1.md](docs/superpowers/plans/2026-12-09-doomsday-trainer-v1.md)

## Develop

```sh
npm install
npm run dev        # local dev server
npm test           # unit tests (Vitest)
npm run typecheck  # TypeScript, strict
npm run build      # one self-contained file: dist/index.html
npm run e2e        # browser smoke test against dist/index.html (SMOKE_WIDTH=360 for a small phone)
```

`dist/index.html` has no external requests, so it can be opened straight from
disk or published as a single page.
