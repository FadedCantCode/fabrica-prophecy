# Model v3 test protocol

Written and committed before model v3 was run on 2024-2026.

**Question.** How often does the best honest pre-game model pick the CPBL winner, and does a
high-confidence tier reach a rate worth advertising (the target was 80%)?

**Split.** Settings, inputs and confidence cutoffs were chosen on 2009-2023 only. The holdout is
every decided regular-season game of 2024, 2025 and 2026. Weights for each season are fitted on
earlier seasons only. The holdout is run once with these settings, and the result is reported as it is.

**Model.** Ridge logistic regression on Elo, starting-pitcher form (runs allowed in earlier starts),
starting-pitcher FIP from earlier seasons, and last season's team OPS. It had the lowest dev Brier of the
33 input and setting combinations tried, including gradient boosting.

**Tiers.** Cutoffs are the confidence levels that marked the top 20%, 10% and 5% of dev games. They are
not re-chosen on the holdout.

**Pass marks.**
- Better than a coin flip: the 95% interval of the Brier gain is above zero.
- "80%" claim: the lower end of the tier's 95% range is at or above 80%.

**Known limits.**
- The starter is the pitcher who actually started. Late scratches would make live results slightly worse.
- Earlier results-only models in this repository had already been scored on 2026, so 2026 is less
  untouched than 2024 and 2025.
- 2025 season statistics were not available, so 2026 uses 2024 FIP and OPS.
- No line-ups, bullpen use, injuries, weather or betting odds.

**Data (not included here).**
- Games and starters, 1990-2026: `tests/fixtures/ci_base/games.csv` in github.com/ruan6047/cpbl-analytics.
  That project says it is for study and personal portfolio use only, so its file must not be shipped in a
  paid product without permission. 359 of the 360 games of 2026 match `backend/data/cpbl_2026_games.csv`;
  the other is a suspended game listed under its completion date.
- Season statistics to 2024: github.com/ldkrsi/cpbl-opendata (MIT).

## Follow-up research, 2026-12-25

**The 2024-2026 games were already used for the test above.** The holdout column here is a breakdown of that
same run, not new evidence, and must not be used to pick a cutoff.

| Model said at least | 2009-2023 | 2024-2026 |
|---|---|---|
| 50% (all games) | 2,040 of 3,703 (55.1%) | 582 of 1,073 (54.2%) |
| 55% | 994 of 1,722 (57.7%) | 294 of 491 (59.9%) |
| 60% | 308 of 523 (58.9%) | 78 of 125 (62.4%) |
| 65% | 50 of 78 (64.1%) | 10 of 16 (62.5%) |
| 70% | 6 of 8 | 0 of 1 |

**Upper bound with cheating.** A model given each season's *final* pitcher, hitting and win-rate figures, which
nobody has before a game, was right 62.2% of the time on 2009-2024 (2,524 of 4,061). Its calls at 80% or more
won 37 of 48 (77%).

**Extra signals.** Nine were tested on 2009-2023: reliever use on the previous two days (from winning, losing
and saving pitchers), games in the last four days, home ballpark record, starter short rest, starter long rest,
head-to-head, starter against this opponent, streak, and unfamiliar ballpark. None gave a clear gain; all nine
together made the Brier score slightly worse.

**Not tested: line-ups, full bullpen use, betting odds.** www.cpbl.com.tw refused its schedule and box-score
pages to our cloud machine. stats.cpbl.com.tw disallows automated use of its data API and AI training in
robots.txt. No CPBL odds history with clear terms was found.
