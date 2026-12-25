# Fabrica Prophecy

AI-driven trust score for sports predictions (CPBL / 台灣運彩), built from news + social sentiment.

## Structure

```
frontend/           Website: season replay, report card, early-access signup (React + Vite, deployed on Vercel)
frontend/api/       Signup function. Saves one private Vercel Blob file per email
backend/scripts/    season_backtest.py, model_v2.py, export_replay.py (builds the site's data)
backend/data/       2026 results and backtest output
backend/app/        Earlier FastAPI + SQLite backend. Not used by the website
backend/docs/       Earlier spec and disclaimer copy
legacy-prototype/   Earlier app prototype with demo data. Not deployed
```

Site: `cd frontend && npm install && npm run dev`
Refresh the data: `python3 backend/scripts/export_replay.py`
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

## Legal note

Taiwan Sports Lottery (台灣運彩) is the sole legal sports-betting channel in Taiwan. This project is scoped as an information-analysis tool, not a betting operator — see `backend/docs/onboarding-copy.md` for the required disclaimer language and `backend/docs/technical-spec.md` for the compliance-relevant build order.

## Next steps

1. Add starting pitchers and recent bullpen use, then re-run the season backtest.
2. Collect pre-game 台灣運彩 odds; the real test is beating the odds, not picking winners.
3. Choose a payment provider and set prices. Nothing on the site takes payment yet.
4. Log every 2027 game before first pitch, with timestamps set by a server.
