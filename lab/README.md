# Mana lab

Interactive design page for Lamplighter's color and mana rules. It runs the real engine and card components, so every demo uses live cards and rules.

- `npm run lab` serves it; `npm run build:lab` writes `dist-lab/` (published as a claude.ai Artifact).
- **Hand**: the same hand under each mana model. Models are plug-ins in `models.ts` (`setup`, `check`, `play`); add a proposal by adding an entry to `MODELS`.
- **Run**: replays reward screens with the real `startRun`/`stepRun` under each color rule set in `ruleSets.ts` (mirrors `RULE_SETS` in `src/sim/colorLab.ts`, which cannot be imported in a browser because it runs its CLI on import). Picks are stored and replayed, so a run is rebuilt from seed + picks.
- **Numbers**: in-browser Monte Carlo over hands (`solve` in `models.ts`) and draft-only run replays.
- **Trade-offs**: scores per criterion in `TradeoffLab.tsx`, each linked to a demo.

`tour.html` / `tour.tsx` is the guided walkthrough: one finding per slide, each with one interaction, then "What this shows". Publish `dist-lab/tour.html` as `index.html`.
