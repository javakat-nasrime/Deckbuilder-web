# Balance simulation results, 2026-12-19

First pass, produced by `npm run sim -- <experiment> --runs N`. Content numbers are placeholders, so absolute win rates mean little; compare rows within a table. Every row in a table uses the same seeds and starting decks.

### formulas (1000 runs per row, seeds 1-1000)

| Config | Runs | Win | Avg floor | Deck | Removed | Main Att. | Gated in hand | Turns w/ gated | Gated in deck | Channel/fight | Charge/fight |
|---|---|---|---|---|---|---|---|---|---|---|---|
| weighted / thick | 1000 | 2.5% | 26.8 | 31.7 | 0.0 | 14.9 | 1.6% | 8.2% | 0.24 | 0.35 | 1.57 |
| weighted / balanced | 1000 | 4.4% | 26.8 | 26.8 | 1.8 | 15.3 | 1.1% | 5.5% | 0.08 | 0.24 | 1.77 |
| weighted / thin | 1000 | 6.2% | 24.2 | 18.0 | 4.6 | 11.8 | 1.1% | 5.6% | 0.13 | 0.25 | 1.55 |
| raw / thick | 1000 | 2.4% | 25.9 | 30.9 | 0.0 | 10.8 | 1.7% | 8.7% | 0.28 | 0.37 | 1.49 |
| raw / balanced | 1000 | 2.6% | 24.3 | 24.9 | 1.6 | 9.3 | 2.3% | 11.0% | 0.37 | 0.49 | 1.55 |
| raw / thin | 1000 | 4.7% | 19.8 | 15.1 | 3.9 | 4.6 | 4.5% | 20.2% | 0.93 | 0.94 | 0.95 |
| share / thick | 1000 | 3.1% | 27.8 | 32.5 | 0.0 | 11.1 | 2.0% | 9.7% | 0.53 | 0.43 | 1.71 |
| share / balanced | 1000 | 4.6% | 28.2 | 27.5 | 1.9 | 13.2 | 0.8% | 4.1% | 0.03 | 0.18 | 1.98 |
| share / thin | 1000 | 7.8% | 27.4 | 19.1 | 5.1 | 13.8 | 1.0% | 5.2% | 0.07 | 0.23 | 2.14 |
| highwater / thick | 1000 | 2.5% | 26.8 | 31.7 | 0.0 | 14.9 | 1.6% | 8.2% | 0.24 | 0.35 | 1.57 |
| highwater / balanced | 1000 | 4.4% | 26.8 | 26.8 | 1.8 | 15.3 | 1.1% | 5.5% | 0.08 | 0.24 | 1.77 |
| highwater / thin | 1000 | 6.2% | 24.2 | 18.0 | 4.6 | 11.8 | 1.1% | 5.6% | 0.13 | 0.25 | 1.55 |

### pairs (600 runs per row, seeds 1-600)

| Config | Runs | Win | Avg floor | Deck | Removed | Main Att. | Gated in hand | Turns w/ gated | Gated in deck | Channel/fight | Charge/fight |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Dawn + Noon | 600 | 2.5% | 29.0 | 28.2 | 1.9 | 16.7 | 1.0% | 5.0% | 0.08 | 0.19 | 1.44 |
| Dawn + Gloam | 600 | 0.7% | 19.3 | 22.4 | 1.3 | 11.5 | 1.6% | 7.7% | 0.15 | 0.31 | 1.39 |
| Dawn + Midnight | 600 | 2.5% | 23.7 | 24.5 | 1.6 | 13.1 | 1.3% | 6.9% | 0.14 | 0.35 | 3.94 |
| Dawn + Vigil | 600 | 14.0% | 33.9 | 31.1 | 2.3 | 19.4 | 0.9% | 4.2% | 0.04 | 0.24 | 2.22 |
| Noon + Gloam | 600 | 0.0% | 21.1 | 23.5 | 1.4 | 12.6 | 1.4% | 6.7% | 0.08 | 0.18 | 0.45 |
| Noon + Midnight | 600 | 5.7% | 30.3 | 28.8 | 2.0 | 16.9 | 1.0% | 5.3% | 0.07 | 0.20 | 1.93 |
| Noon + Vigil | 600 | 4.0% | 34.0 | 31.3 | 2.3 | 19.1 | 0.8% | 3.9% | 0.03 | 0.15 | 0.39 |
| Gloam + Midnight | 600 | 0.2% | 21.2 | 23.4 | 1.4 | 12.4 | 1.3% | 6.7% | 0.13 | 0.26 | 1.71 |
| Gloam + Vigil | 600 | 1.0% | 28.0 | 27.6 | 1.9 | 16.2 | 1.1% | 5.2% | 0.04 | 0.22 | 0.75 |
| Midnight + Vigil | 600 | 8.2% | 29.3 | 27.7 | 2.0 | 16.2 | 0.9% | 5.0% | 0.08 | 0.32 | 3.11 |

### slack (600 runs per row, seeds 1-600)

| Config | Runs | Win | Avg floor | Deck | Removed | Main Att. | Gated in hand | Turns w/ gated | Gated in deck | Channel/fight | Charge/fight |
|---|---|---|---|---|---|---|---|---|---|---|---|
| slack 0 | 600 | 4.2% | 26.9 | 27.8 | 1.8 | 16.2 | 0.1% | 0.4% | 0.01 | 0.02 | 1.55 |
| slack 1 | 600 | 2.8% | 26.2 | 26.4 | 1.7 | 15.0 | 1.1% | 5.5% | 0.08 | 0.24 | 1.68 |
| slack 2 | 600 | 2.5% | 27.0 | 25.5 | 1.8 | 13.3 | 1.5% | 7.5% | 0.10 | 0.34 | 1.80 |
| slack off | 600 | 2.0% | 26.1 | 23.3 | 1.8 | 10.9 | 1.8% | 8.9% | 0.14 | 0.41 | 1.69 |

### channel (600 runs per row, seeds 1-600)

| Config | Runs | Win | Avg floor | Deck | Removed | Main Att. | Gated in hand | Turns w/ gated | Gated in deck | Channel/fight | Charge/fight |
|---|---|---|---|---|---|---|---|---|---|---|---|
| channel 0 | 600 | 3.0% | 26.0 | 26.3 | 1.7 | 14.9 | 1.1% | 5.6% | 0.09 | 0.00 | 1.67 |
| channel 1 | 600 | 2.8% | 26.2 | 26.4 | 1.7 | 15.0 | 1.1% | 5.5% | 0.08 | 0.24 | 1.68 |
| channel unlimited | 600 | 2.8% | 26.2 | 26.4 | 1.7 | 14.9 | 1.1% | 5.5% | 0.09 | 0.24 | 1.68 |
