# Fabrica Prophecy — MVP Technical Spec

Scope: one sport (e.g. CPBL), news + X ingestion only, screenshot upload optional for v1.1.

---

## 1. Database Schema

```sql
-- Users
CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT UNIQUE NOT NULL,
  age_verified BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Subscriptions (flat fee only — never outcome-contingent pricing)
CREATE TABLE subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id),
  plan TEXT CHECK (plan IN ('trial','monthly','annual')),
  status TEXT CHECK (status IN ('active','expired','canceled')),
  started_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ
);

-- Matches (single sport for MVP)
CREATE TABLE matches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sport TEXT NOT NULL,                 -- 'CPBL', 'NBA', etc.
  home_team TEXT NOT NULL,
  away_team TEXT NOT NULL,
  starts_at TIMESTAMPTZ NOT NULL,
  status TEXT CHECK (status IN ('upcoming','live','completed')),
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Raw ingested items (news + X only for MVP)
CREATE TABLE source_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id UUID REFERENCES matches(id),
  platform TEXT CHECK (platform IN ('news','twitter')),  -- add 'instagram','threads','dcard' in v2
  source_url TEXT NOT NULL,
  author_handle TEXT,
  content_excerpt TEXT,                -- short excerpt only, never full reproduction
  published_at TIMESTAMPTZ,
  ingested_at TIMESTAMPTZ DEFAULT now(),
  sentiment_direction TEXT CHECK (sentiment_direction IN ('home','away','over','under','neutral')),
  sentiment_strength NUMERIC(4,3),     -- 0.000–1.000
  source_credibility_weight NUMERIC(4,3)  -- snapshotted from source_credibility at ingest time
);

-- Source credibility registry — evolves via backtesting, not fixed forever
CREATE TABLE source_credibility (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  platform TEXT NOT NULL,
  author_handle TEXT NOT NULL,
  tier TEXT CHECK (tier IN ('verified_journalist','known_analyst','general')),
  historical_hit_rate NUMERIC(4,3),
  sample_size INT DEFAULT 0,
  last_updated TIMESTAMPTZ DEFAULT now(),
  UNIQUE(platform, author_handle)
);

-- Computed trust scores — one row per computation run (keep history, don't overwrite)
CREATE TABLE trust_scores (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id UUID REFERENCES matches(id),
  direction TEXT,                      -- e.g. 'home_win', 'over'
  confidence NUMERIC(4,3),             -- 0.000–1.000
  source_count INT,
  summary_text TEXT,                   -- plain-language "why", generated fresh each run
  computed_at TIMESTAMPTZ DEFAULT now()
);

-- Actual outcomes — required for backtesting the formula
CREATE TABLE outcomes (
  match_id UUID PRIMARY KEY REFERENCES matches(id),
  actual_result TEXT,
  recorded_at TIMESTAMPTZ DEFAULT now()
);
```

**Notes:**
- `trust_scores` is append-only (never UPDATE) so you can backtest score-vs-outcome over time.
- `content_excerpt` should stay short (a line or two) — storing full articles/posts verbatim creates copyright exposure and isn't needed for scoring.
- `source_credibility_weight` is copied onto `source_items` at ingest time (not joined live) so historical scores stay reproducible even after credibility weights are retuned.

---

## 2. API Endpoints

### Auth
```
POST /auth/signup            { email, password }
POST /auth/login             { email, password } → { token }
POST /auth/verify-age        { user_id, confirmed: true }
```

### Matches
```
GET  /matches?sport=CPBL&date=today
     → [{ id, home_team, away_team, starts_at, trust_score_badge }]

GET  /matches/{match_id}
     → {
         match: {...},
         trust_score: { direction, confidence, summary_text, computed_at },
         top_sources: [{ platform, author_handle, excerpt, url, sentiment_direction }]
       }
```

### Trust score
```
GET  /matches/{match_id}/trust-score       -- latest score only
POST /internal/matches/{match_id}/refresh  -- cron/admin trigger, recompute now
```

### Screenshot upload (v1.1)
```
POST /uploads/betslip   multipart/form-data: image
     → { matched: true, match_id }  |  { matched: false, reason }
```

### Subscription
```
POST /subscriptions/checkout   { plan: 'trial' | 'monthly' | 'annual' }
     → { checkout_url }
GET  /subscriptions/me
     → { status, plan, expires_at }
```

### Internal (cron-triggered, not user-facing)
```
POST /internal/ingest/news      -- pull + tag new articles to open matches
POST /internal/ingest/twitter   -- pull + tag new posts to open matches
POST /internal/backtest/run     -- recompute source_credibility.historical_hit_rate
```

---

## 3. Suggested build order

1. `matches` + `source_items` tables, manual seed data for one CPBL week.
2. News ingestion job → populate `source_items`.
3. Scoring job (the confidence formula) → populate `trust_scores`.
4. `GET /matches` + `GET /matches/{id}` + match list/detail screens.
5. Add X ingestion.
6. Backtest job once you have ~2–3 weeks of `outcomes` data — this is what tunes `source_credibility_weight` from guessed tiers to real numbers.
7. Auth + subscription paywall last — don't gate the product behind payment until the score is actually validated by backtesting.
