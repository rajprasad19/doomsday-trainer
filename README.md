# Doomsday Trainer

A practice tool for **Legacy Doomsday**. Pick or paste a decklist, take one of the
hand-written drills or deal a random spot, build the five-card Doomsday pile, play
it out in a sandbox, and compare it with reference answers.

- Design: [docs/superpowers/specs/2026-12-09-doomsday-trainer-design.md](docs/superpowers/specs/2026-12-09-doomsday-trainer-design.md)
- Plan: [docs/superpowers/plans/2026-12-09-doomsday-trainer-v1.md](docs/superpowers/plans/2026-12-09-doomsday-trainer-v1.md)

## Develop

```sh
npm install
npm run dev        # local dev server
npm test           # unit tests (Vitest)
npm run typecheck  # TypeScript, strict
npm run build      # one self-contained file: dist/index.html
npm run e2e        # browser smoke test against dist/index.html
```

`dist/index.html` has no external requests, so it can be opened straight from
disk or published as a single page.
