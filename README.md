# Fabrica Prophecy

AI-driven trust score for sports predictions (CPBL / 台灣運彩), built from news + social sentiment.

## Structure

```
frontend/           React + Vite prototype (UI, mock data, trust-score formula)
backend/docs/       Database schema, API spec, onboarding/disclaimer copy
backend/scripts/    Backtest simulation, real-data ingestion demo, production ingestion connectors
```

## Status (as of first backtest)

- Trust-score formula implemented (credibility x recency weighting) — see `backend/scripts/backtest_trust_score.py`
- **Not yet calibrated**: synthetic backtest shows ~55-60% accuracy across all confidence buckets instead of climbing at high confidence. Needs either a minimum-source-count gate or post-hoc calibration before shipping.
- Frontend prototype deployed as a standalone Vite app (see `frontend/`) — CPBL match list, live trust-gauge, onboarding + legal disclaimer screens (Traditional Chinese, Taiwan Sports Lottery compliance framing).
- Real ingestion proven conceptually in `backend/scripts/real_ingestion_demo.py` using live-searched news; production ingestion connector code (NewsAPI + X API) is in `backend/scripts/ingestion_connectors.py` and needs real API keys + a hosting target (not Vercel — needs a persistent process or Vercel Cron).

## Legal note

Taiwan Sports Lottery (台灣運彩) is the sole legal sports-betting channel in Taiwan. This project is scoped as an information-analysis tool, not a betting operator — see `backend/docs/onboarding-copy.md` for the required disclaimer language and `backend/docs/technical-spec.md` for the compliance-relevant build order.

## Next steps

1. Get real historical CPBL results + news/X data to re-run the backtest for real (not synthetic).
2. Fix calibration before adding a paywall.
3. Deploy `frontend/` to Vercel (connect this repo directly once pushed, instead of manual zip upload).
4. Stand up `backend/scripts/ingestion_connectors.py` on a small persistent server with real API keys.
