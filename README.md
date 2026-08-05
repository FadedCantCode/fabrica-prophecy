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

## Status

- **Trust-score formula implemented** (credibility x recency weighting), now running both in the
  frontend (client-side, mock data) and the backend (`backend/app/scoring.py`, real DB rows).
- **Not yet calibrated**: synthetic backtest (`backend/scripts/backtest_trust_score.py`) shows
  ~55-60% accuracy across all confidence buckets instead of climbing at high confidence. Needs
  either a minimum-source-count gate or post-hoc calibration before shipping — see that script's
  output for the actual numbers.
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

1. Get real historical CPBL results + news/X data to re-run the backtest for real (not synthetic).
2. Fix calibration before adding a paywall.
3. Deploy `frontend/` to Vercel (connect this repo directly once pushed, instead of manual zip upload).
4. Stand up `backend/scripts/ingestion_connectors.py` on a small persistent server with real API keys.
