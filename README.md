# Fabrica Prophecy

AI-driven trust score for sports predictions (CPBL / 台灣運彩), built from news + social sentiment.

## Structure

```
frontend/           React + Vite prototype (UI, mock data + live formula, 4-screen onboarding)
backend/app/        FastAPI + SQLite backend implementing the schema/API from technical-spec.md
backend/docs/       Database schema, API spec, onboarding/disclaimer copy (source of truth for the above)
backend/scripts/    Backtest simulation, real-data ingestion demo, production ingestion connectors
```

## Running the backend locally

```
cd backend
pip install -r requirements.txt
python3 -m app.seed        # populates matches + real-search-sourced signals
uvicorn app.main:app --reload
```

Then hit `http://localhost:8000/matches` or `http://localhost:8000/docs` (auto-generated API explorer).
Tested end-to-end: seed → list → detail → trust score, all confirmed working against the real
中信兄弟 vs 味全龍 signals from `backend/scripts/real_ingestion_demo.py`.

## Status: no proven edge, do not sell predictions yet

`python3 backend/scripts/season_backtest.py` replays the 2026 CPBL regular season using only
results from before each game day. On the 296 decided games where both teams had 20+ results:

| Model | Correct |
|---|---|
| Elo | 156 (52.7%) |
| Log5 (used for the logged predictions) | 153 (51.7%) |
| Pick the better record | 152 (51.4%) |
| Always pick the home team | 146 (49.3%) |

None is distinguishable from a coin flip, and Log5 is overconfident: calls averaging 71.5% won 55.7%.
The sentiment score has never been tested on a full season. The earlier 5-game "80%" is withdrawn.

- **Trust-score formula implemented** (credibility x recency weighting), now running both in the
  frontend (client-side, mock data) and the backend (`backend/app/scoring.py`, real DB rows).
- **Frontend**: all 4 onboarding screens from `backend/docs/onboarding-copy.md` are implemented
  (welcome, age gate, legal disclaimer, subscription) plus CPBL match list and live trust-gauge detail view.
- **Backend**: implements `GET /matches`, `GET /matches/{id}`, `GET /matches/{id}/trust-score` from
  `backend/docs/technical-spec.md`. Auth/subscription endpoints from the spec are not yet built —
  stubbed out, not started.
- Real ingestion proven conceptually in `backend/scripts/real_ingestion_demo.py` using live-searched
  news (same data now seeded into the backend DB); production ingestion connector code (NewsAPI + X
  API) is in `backend/scripts/ingestion_connectors.py` and needs real API keys + a hosting target
  (not Vercel — needs a persistent process or Vercel Cron).

## Legal note

Taiwan Sports Lottery (台灣運彩) is the sole legal sports-betting channel in Taiwan. This project is scoped as an information-analysis tool, not a betting operator — see `backend/docs/onboarding-copy.md` for the required disclaimer language and `backend/docs/technical-spec.md` for the compliance-relevant build order.

## Next steps

1. Add starting pitchers and recent bullpen use, then re-run the season backtest.
2. Collect pre-game 台灣運彩 odds; the real test is beating the odds, not picking winners.
3. Replace the demo matches in the frontend with backend data.
4. Log every 2027 game before first pitch, with timestamps set by a server.
