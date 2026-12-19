# Balance simulation results, 2026-12-19

Produced by `npm run sim -- <experiment> --runs N` after the first Gloam/Vigil balance pass. Content numbers are placeholders, so absolute win rates mean little; compare rows within a table. Every row in a table uses the same seeds and starting decks.

### formulas (1000 runs per row, seeds 1-1000)

| Config | Runs | Win | Avg floor | Deck | Removed | Main Att. | Gated in hand | Turns w/ gated | Gated in deck | Channel/fight | Charge/fight |
|---|---|---|---|---|---|---|---|---|---|---|---|
| weighted / thick | 1000 | 1.8% | 27.8 | 32.5 | 0.0 | 15.4 | 1.6% | 8.1% | 0.25 | 0.34 | 1.50 |
| weighted / balanced | 1000 | 2.9% | 27.9 | 27.4 | 1.9 | 15.8 | 1.1% | 5.3% | 0.07 | 0.23 | 1.69 |
| weighted / thin | 1000 | 4.5% | 24.9 | 18.3 | 4.7 | 12.1 | 1.1% | 5.3% | 0.12 | 0.23 | 1.49 |
| raw / thick | 1000 | 1.4% | 26.3 | 31.1 | 0.0 | 10.9 | 1.9% | 9.2% | 0.31 | 0.39 | 1.37 |
| raw / balanced | 1000 | 1.6% | 25.0 | 25.2 | 1.7 | 9.5 | 2.3% | 11.2% | 0.37 | 0.49 | 1.48 |
| raw / thin | 1000 | 1.2% | 19.7 | 15.2 | 3.9 | 4.6 | 4.5% | 19.8% | 0.87 | 0.91 | 0.95 |
| share / thick | 1000 | 1.6% | 28.5 | 33.0 | 0.0 | 11.3 | 2.1% | 10.4% | 0.59 | 0.45 | 1.60 |
| share / balanced | 1000 | 3.1% | 28.9 | 27.9 | 2.0 | 13.4 | 0.8% | 4.1% | 0.03 | 0.18 | 1.92 |
| share / thin | 1000 | 6.4% | 28.0 | 19.2 | 5.2 | 14.2 | 1.1% | 5.4% | 0.08 | 0.24 | 2.02 |
| highwater / thick | 1000 | 1.8% | 27.8 | 32.5 | 0.0 | 15.4 | 1.6% | 8.1% | 0.25 | 0.34 | 1.50 |
| highwater / balanced | 1000 | 2.9% | 27.9 | 27.4 | 1.9 | 15.8 | 1.1% | 5.3% | 0.07 | 0.23 | 1.69 |
| highwater / thin | 1000 | 4.5% | 24.9 | 18.3 | 4.7 | 12.1 | 1.1% | 5.3% | 0.12 | 0.23 | 1.49 |

### pairs (600 runs per row, seeds 1-600)

| Config | Runs | Win | Avg floor | Deck | Removed | Main Att. | Gated in hand | Turns w/ gated | Gated in deck | Channel/fight | Charge/fight |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Dawn + Noon | 600 | 3.0% | 28.8 | 27.9 | 1.9 | 16.4 | 1.1% | 5.2% | 0.09 | 0.20 | 1.40 |
| Dawn + Gloam | 600 | 2.0% | 23.6 | 25.3 | 1.6 | 13.9 | 1.5% | 7.1% | 0.10 | 0.27 | 1.28 |
| Dawn + Midnight | 600 | 3.5% | 23.2 | 24.1 | 1.6 | 12.8 | 1.3% | 7.1% | 0.15 | 0.36 | 3.81 |
| Dawn + Vigil | 600 | 6.3% | 30.9 | 28.9 | 2.1 | 17.6 | 0.9% | 4.4% | 0.04 | 0.26 | 2.22 |
| Noon + Gloam | 600 | 0.0% | 24.6 | 25.9 | 1.7 | 14.8 | 1.3% | 6.2% | 0.06 | 0.15 | 0.47 |
| Noon + Midnight | 600 | 5.8% | 29.9 | 28.4 | 2.0 | 16.7 | 1.1% | 5.8% | 0.10 | 0.21 | 1.89 |
| Noon + Vigil | 600 | 1.0% | 31.9 | 29.6 | 2.1 | 17.9 | 0.8% | 3.9% | 0.03 | 0.16 | 0.43 |
| Gloam + Midnight | 600 | 1.7% | 26.0 | 26.7 | 1.7 | 15.3 | 1.3% | 6.3% | 0.10 | 0.22 | 1.64 |
| Gloam + Vigil | 600 | 2.5% | 31.3 | 30.1 | 2.1 | 18.5 | 1.0% | 4.9% | 0.04 | 0.20 | 0.72 |
| Midnight + Vigil | 600 | 2.0% | 26.5 | 25.8 | 1.8 | 14.7 | 1.0% | 5.5% | 0.09 | 0.36 | 3.28 |

### slack (600 runs per row, seeds 1-600)

| Config | Runs | Win | Avg floor | Deck | Removed | Main Att. | Gated in hand | Turns w/ gated | Gated in deck | Channel/fight | Charge/fight |
|---|---|---|---|---|---|---|---|---|---|---|---|
| slack 0 | 600 | 3.7% | 27.5 | 28.2 | 1.9 | 16.4 | 0.1% | 0.4% | 0.01 | 0.02 | 1.51 |
| slack 1 | 600 | 2.8% | 27.8 | 27.4 | 1.9 | 15.8 | 1.0% | 5.3% | 0.07 | 0.23 | 1.67 |
| slack 2 | 600 | 1.5% | 28.0 | 26.1 | 1.9 | 13.9 | 1.5% | 7.4% | 0.09 | 0.32 | 1.79 |
| slack off | 600 | 2.0% | 27.3 | 23.9 | 1.9 | 11.4 | 1.8% | 8.8% | 0.13 | 0.40 | 1.70 |

### channel (600 runs per row, seeds 1-600)

| Config | Runs | Win | Avg floor | Deck | Removed | Main Att. | Gated in hand | Turns w/ gated | Gated in deck | Channel/fight | Charge/fight |
|---|---|---|---|---|---|---|---|---|---|---|---|
| channel 0 | 600 | 2.8% | 27.6 | 27.3 | 1.9 | 15.7 | 1.1% | 5.6% | 0.09 | 0.00 | 1.68 |
| channel 1 | 600 | 2.8% | 27.8 | 27.4 | 1.9 | 15.8 | 1.0% | 5.3% | 0.07 | 0.23 | 1.67 |
| channel unlimited | 600 | 2.8% | 27.8 | 27.4 | 1.9 | 15.8 | 1.0% | 5.3% | 0.07 | 0.23 | 1.67 |
