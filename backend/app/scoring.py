"""
Same credibility x recency formula proven out in backend/scripts/backtest_trust_score.py,
now wired to read real source_items rows instead of synthetic/mock data.

Reminder from the backtest: this formula is NOT yet calibrated (high-confidence
buckets didn't outperform mid-confidence ones on synthetic data). Don't treat
`confidence` here as production-ready accuracy until re-validated on real
historical CPBL outcomes.
"""

import math
from datetime import datetime, timezone


def recency_weight(published_at: datetime, now: datetime, half_life_hours=24):
    if published_at is None:
        return 0.0
    if published_at.tzinfo is None:
        published_at = published_at.replace(tzinfo=timezone.utc)
    if now.tzinfo is None:
        now = now.replace(tzinfo=timezone.utc)
    hours_ago = max((now - published_at).total_seconds() / 3600, 0)
    return math.pow(0.5, hours_ago / half_life_hours)


def compute_trust_score(source_items, now: datetime = None):
    """
    source_items: list of SourceItem ORM rows for one match.
    Returns dict: { direction, confidence, source_count }
    """
    if now is None:
        now = datetime.now(timezone.utc)

    weights = {"home": 0.0, "away": 0.0}
    total_weight = 0.0

    for item in source_items:
        if item.sentiment_direction not in ("home", "away"):
            continue
        credibility = float(item.source_credibility_weight or 0.3)
        w = credibility * recency_weight(item.published_at, now)
        weights[item.sentiment_direction] += w
        total_weight += w

    if total_weight == 0:
        return {"direction": None, "confidence": 0.0, "source_count": len(source_items)}

    direction = "home" if weights["home"] >= weights["away"] else "away"
    confidence = max(weights["home"], weights["away"]) / total_weight

    return {
        "direction": direction,
        "confidence": round(confidence, 3),
        "source_count": len(source_items),
    }
