# Deckbuilder-web

Working title *Lamplighter*: a mobile-first web roguelike deckbuilder built on five colors of light (the Hours: Dawn, Noon, Gloam, Midnight, Vigil).

This repository is at **phase 2: playable mobile prototype** on top of the phase 1 rules engine and balance simulator.

```sh
npm install
npm run dev          # prototype at http://localhost:5173 (also on your LAN, for phones)
npm run build        # static site in dist/
npm test             # engine tests (Vitest)
npm run typecheck
npm run sim          # 4 Attunement formulas x 3 drafting styles, 200 runs per row
npm run sim -- pairs --runs 600     # per color pair
npm run sim -- slack                # reward filtering slack 0 / 1 / 2 / off
npm run sim -- channel              # Channel off / 1 per turn / unlimited
```

Simulator output goes to `sim-out/` (Markdown and JSON with every run). A full run takes about 10 ms.

## Layout

| Path | What it is |
|---|---|
| `src/engine/types.ts` | All state and content types. Plain JSON-serializable data. |
| `src/engine/combat.ts` | Combat rules. `step` mutates (simulator), `applyAction` clones (UI). |
| `src/engine/attunement.ts` | The four Attunement formulas and the gate check. |
| `src/engine/run.ts` | Run layer: acts, rewards with filtering, shops, removal, rests, events. |
| `src/engine/rules.ts` | `Rules`: every knob the simulator compares (formula, slack, Channel, Charge, HP, Energy). |
| `src/engine/rng.ts` | Seeded RNG stored inside the state, so a saved run replays exactly. |
| `src/content/` | Colors, cards, enemies, encounters, starting decks. The engine never imports content. |
| `src/sim/` | Greedy combat bot, drafting bots (thin, balanced, thick), run simulator, CLI. |
| `src/ui/` | React + Vite mobile UI: combat, rewards, Peddler, Hearth, Wayside. |
| `test/` | Engine tests. |
| `docs/` | Simulation results. |

## Prototype UI (phase 2)

Portrait, touch-first, max 520 px wide. Runs the real engine: a whole 3-act climb on the phase 1 linear node list, saved to `localStorage` after every action.

- **Combat.** Tap a card to raise it (keywords explained above it), then tap Play or an enemy; or drag a card onto an enemy. Riders show as a toggle, on by default when Charge covers them and off when Gloam would pay HP. Gated cards show a lock and offer Channel. Enemy intents show net numbers; the hero bar shows incoming damage and how much gets through Block and Vigil Charge. Charge orbs show what each Hour's quirk will do at end of turn.
- **Run screens.** Pair choice (two of the five Hours, with the pair's signature card), card rewards with Attunement preview, Peddler (buy, burn a card), Hearth, Wayside event, end screen.
- **Assets.** All art is code-generated SVG (cut-paper cards, enemies, backdrops); sounds are synthesized with Web Audio; fonts are Fraunces and Inter (SIL OFL, via Fontsource). No third-party images or audio.

## Rules implemented

**Mana.** Energy (3 per turn, +1 after the act 1 boss) pays for cards. Attunement is a hard gate per color, computed from the deck when combat starts. Charge: each colored card played adds 1 Charge of each of its colors; riders (`Noon 2: ...`) spend it; Charge empties at end of turn. A gated card can be Channeled (discarded) for 1 Charge of its color or a draw, once per turn. Card rewards are filtered to cards whose Attunement shortfall after drafting is at most 1; shops are unfiltered.

**Attunement formulas** (`Rules.attunement`):

| Formula | Rule |
|---|---|
| `weighted` (default) | Sum of pips printed on cards: basics 0, commons 1, rares 2, gold 1 per color. |
| `raw` | Cards of the color, basics included, minus the starting deck's count. |
| `share` | `round(25 * pips / max(deck size, 20))`. |
| `highwater` | Weighted pips, but never drops when cards leave the deck. |

A card always counts toward its own requirement, so a common with requirement 1 is playable as soon as it is drafted. Requirements above a card's own pips are what make it a commitment.

**Color quirks** (from the color spec): Dawn gains 1 Charge per Wisp at turn start; Noon's unspent Charge deals 1 damage each to the front enemy at end of turn; Gloam may pay 2 HP per missing Charge; Midnight's Charge persists (cap 6); Vigil's unspent Charge gives 1 Block each. End-of-turn order: Wisps strike, Noon damage, Vigil Block, Charge empties.

**Keywords:** Wisp (max 3, a 4th summon grows the weakest; HP equals power), Grow, Streak (counts the current card), Exposed, Toll, Fade, Wither, Foresee (pauses for a player choice), Hold, Stall (Steadfast elites and bosses take half damage on their next action instead of skipping), Ward, Riposte, Chorus. Enemy traits: Pierce, Regen, Bristle (Block per card you play), Strength, Weak.

Rules choices made where the spec was silent: a card's own Charge is added after its rider is paid (flag `chargeSelfFunds`); "cards played this turn" counts include the current card; Gloam's HP payment cannot reduce HP to 0; gold cards name one color for their rider.

## First simulation results

Full tables: [docs/sim-results-2026-12-19.md](docs/sim-results-2026-12-19.md). Bots are greedy and content numbers are placeholders, so absolute win rates are low (1 to 7%) and average floor reached (out of 45) is the steadier measure.

- **Dead cards are rare under the working design.** With weighted pips and slack 1, about 1% of cards in hand are gated and 5% of turns start with one. Slack 0 brings that near 0%; turning filtering off nearly doubles it.
- **Raw count punishes thinning, as predicted.** The thin-deck bot under `raw` reaches floor 19.7 (vs 24.9 under `weighted`) and starts 20% of turns with a gated card, because removing basics lowers Attunement.
- **Weighted pips does not reward big decks.** Thin decks win more often than thick ones (4.5% vs 1.8%), though they die earlier more often.
- **High-water is identical to weighted** in every metric, because the bots only remove basics, which carry 0 pips. Decision (2026-12-19): keep weighted pips without high-water. The formula stays selectable for the simulator.
- **Share of deck did slightly better** (floor 28.0 to 28.9, best thin-deck results), but thick decks under it carry the most gated cards (0.59 per deck). It is the alternative if thinning should pay off more.
- **Channel barely matters** while filtering is on: about 0.23 uses per fight, with no measurable effect on results.
- **Color balance after the first pass:** Gloam was buffed (lower Toll, stronger Wither, a healing common, Siphon Dusk) and Vigil trimmed (Riposte and Block numbers). The spread of average floor across pairs narrowed from 19.3–34.0 to 23.2–31.9. Vigil pairs still reach the furthest; Dawn + Midnight and Dawn + Gloam are now the weakest.

## License

GPL-3.0. Assets will be self-made or license-free.
