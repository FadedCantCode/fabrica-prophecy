# Live win model: test results

Input: inning, half, score and a pre-game chance (model v3). Output: chance the home team wins.
Code: `backend/scripts/live_win_model.py`. Full output: `backend/data/live_win_output.txt`.

**All 357 decided games of 2026, replayed after each inning**

| After inning | Model picks the winner | 95% range |
|---|---|---|
| Before the game | 52.1% | 47-57% |
| 3 | 67.2% | 62-72% |
| 5 | 73.9% | 69-78% |
| 6 | 81.2% | 77-85% |
| 7 | 85.1% | 81-88% |
| 8 | 90.2% | 87-93% |

**Are its percentages honest?** Calls between 80% and 90% averaged 85.4% and were right 87.2% of the time
(452 checks). Calls between 60% and 70% were right only 57.2% of the time (383 checks, many from the same games).

**What must be said next to any of these numbers**
- State the inning. "85% accurate" without "after the 7th inning" is misleading.
- Most of the accuracy is the scoreboard. Picking whoever leads after the 7th was right in 90.2% of the
  games that were not tied. The model adds an honest percentage and a call for tied games, not better picks.
- Bookmakers see the score too. Nothing here shows a betting edge, and that has not been tested.
- The model does not know outs, runners or who is pitching.

**How it was kept fair**
- Scoring rates come from earlier seasons: 2018-2022 for the table, 2018-2025 for the replay.
- A first version was 4-5 points too cautious on CPBL 2023-2026. The fix (slope 1.105) was fitted on 45,004
  Korean and US situations, not on CPBL. It was committed before the replay; only two field names in the file
  reader changed afterwards. The need for a fix was seen on CPBL games, which include 2026.
- After the fix the model is still 2-3 points cautious in the 2023-2026 table.

**Data and terms (nothing is included here)**
- Situation tables for CPBL, KBO and MLB: `reports/` in github.com/AnHsi0714/CPBL2outStealDecision (no licence stated).
- 2026 inning scores: `history/A/2026` in github.com/derek9501/get (no licence stated), copied from the
  stats.cpbl.com.tw data API. That site disallows automated API access and AI training, so these files were used
  only to score the finished model. Do not train on them.
- A live product needs a licensed live-score feed.

## Website version: the visitor types in the score

`frontend/src/live.js` runs the model in the browser with no data feed. It uses a fixed 52% home chance instead
of model v3, so it does not know which team is stronger. On the 2026 replay that version was right 78.9% of the time after six innings,
84.8% after seven and 90.7% after eight. The replay used scoring rates from 2018-2025; the website uses 2026.
`python3 backend/scripts/check_live_js.py` checks the browser and Python versions agree.
