# Fabrica Prophecy

AI-driven trust score for sports predictions (CPBL / 台灣運彩), built from news + social sentiment.

## Structure

```
frontend/           Website: season replay, report card, early-access signup (React + Vite, deployed on Vercel)
frontend/api/       subscribe.js saves one private Vercel Blob file per email. score.js reads and saves the scoreboard
backend/scripts/    season_backtest.py, model_v2.py, model_v3.py, live_win_model.py, export_replay.py (builds the site's data)
backend/data/       2026 results and backtest output
backend/app/        Earlier FastAPI + SQLite backend. Not used by the website
backend/docs/       Earlier spec and disclaimer copy
legacy-prototype/   Earlier app prototype with demo data. Not deployed
```

Site: `cd frontend && npm install && npm run dev`
Refresh the data: `python3 backend/scripts/export_replay.py`
Checks: GitHub runs `.github/workflows/check.yml` on every pull request and push to main. It builds the site and confirms the published numbers match the data
Scoreboard: set `SCOREBOARD_KEY` (12+ characters) in Vercel, Settings, Environment Variables, and redeploy. Then type scores at
`/?edit`, about once per half-inning. Visitors see them within about 30 seconds. With no games entered, the board is hidden.
It stops at 1,500 saves a month, because passing Vercel's free 2,000 would block the signup list too for 30 days
Tests: `cd frontend && npm test`
Signups: Vercel dashboard, Storage, `fabrica-prophecy-signups`, folder `signups/`

## Status: no proven edge, do not sell predictions yet

`python3 backend/scripts/season_backtest.py` replays the 2026 CPBL regular season using only
results from before each game day. On the 296 decided games where both teams had 20+ results:

| Model | Correct |
|---|---|
| Elo | 156 (52.7%) |
| Log5 (used for the two logged predictions) | 153 (51.7%) |
| Pick the better record | 152 (51.4%) |
| Logistic model, six inputs (model_v2.py) | 148 (50.0%) |
| Always pick the home team | 146 (49.3%) |

None is distinguishable from a coin flip, and Log5 is overconfident: calls averaging 71.5% won 55.7%.
The sentiment score has never been tested on a full season. The earlier 5-game "80%" is withdrawn.

The website uses Elo because its probabilities were the closest to honest (Brier 0.2515, against
0.2500 for a coin flip and 0.2642 for Log5).

### Model v3 (starting pitchers added): a small real edge, nowhere near 80%

Tuned on 2009-2023, then run once on every decided game of 2024-2026
([protocol](backend/docs/model-v3-protocol.md), [full output](backend/data/model_v3_output.txt)):

| 2024-2026, unseen | Correct | 95% range |
|---|---|---|
| Model v3, all games | 582 of 1,073 (54.2%) | 51.2%-57.2% |
| Always pick the home team | 560 of 1,073 (52.2%) | 49.2%-55.2% |
| v3 high-confidence tier (top 20% cutoff) | 117 of 190 (61.6%) | 54.5%-68.2% |
| v3 top 10% cutoff | 60 of 94 (63.8%) | 53.8%-72.8% |

Its probabilities beat a coin flip (Brier 0.2456, 95% interval of the gain above zero) and are close to
honest: the 61.6% tier was predicted at 61.5%. Its lead over always picking the home team is within noise.
It does not support an 80% claim: the most confident of the 1,073 calls was 70.4%.
The website still uses Elo. Moving it to v3 needs a permitted source of starting pitchers.

### Live win model: 80-90% late in the game

Given the score, the live model picked the winner of 2026 games 81% of the time after six innings, 85% after
seven and 90% after eight ([results and required wording](backend/docs/live-model.md)). Most of that comes from
knowing the score, and no betting edge has been shown. The website version lets visitors type in the score, so it needs no feed.
Automatic updates would need a licensed one.

## Legal note

Taiwan Sports Lottery (台灣運彩) is the sole legal sports-betting channel in Taiwan. This project is scoped as an information-analysis tool, not a betting operator — see `backend/docs/onboarding-copy.md` for the required disclaimer language and `backend/docs/technical-spec.md` for the compliance-relevant build order.

## Next steps

1. Get a permitted, daily source of starting pitchers so v3 can run live. Then test line-ups and bullpen use.
2. Collect pre-game 台灣運彩 odds; the real test is beating the odds, not picking winners.
3. Choose a payment provider and set prices. Nothing on the site takes payment yet.
4. Log every 2027 game before first pitch, with timestamps set by a server.
