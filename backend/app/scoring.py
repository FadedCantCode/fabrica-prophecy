"""
Same credibility x recency formula proven out in backend/scripts/backtest_trust_score.py,
now wired to read real source_items rows instead of synthetic/mock data.

Includes the confidence-shrinkage fix validated in
backend/scripts/real_historical_backtest.py: with few signals, the raw
weighted-agreement ratio is mathematically guaranteed to hit ~100% whenever
they happen to agree (there's nothing to disagree with), regardless of how
reliable those signals actually are. Shrinking toward 50% based on how many
independent signals contributed makes low-evidence calls look as uncertain
as they actually are, instead of falsely confident.
"""

import math
from datetime import datetime, timezone

MIN_SOURCES_FOR_FULL_CONFIDENCE = 5  # same value validated in the historical backtest


def recency_weight(published_at: datetime, now: datetime, half_life_hours=24):
    if published_at is None:
        return 0.0
    if published_at.tzinfo is None:
        published_at = published_at.replace(tzinfo=timezone.utc)
    if now.tzinfo is None:
        now = now.replace(tzinfo=timezone.utc)
    hours_ago = max((now - published_at).total_seconds() / 3600, 0)
    return math.pow(0.5, hours_ago / half_life_hours)


def compute_trust_score(source_items, now: datetime = None,
                         min_sources_for_full_confidence: int = MIN_SOURCES_FOR_FULL_CONFIDENCE):
    """
    source_items: list of SourceItem ORM rows for one match.
    Returns dict: { direction, confidence, raw_confidence, source_count, contributing_count }

    `confidence` is the shrunk, honest number to show users.
    `raw_confidence` is kept in the response for debugging/backtesting only —
    don't surface it in the product UI, it's the overconfident version.
    """
    if now is None:
        now = datetime.now(timezone.utc)

    weights = {"home": 0.0, "away": 0.0}
    total_weight = 0.0
    contributing_count = 0

    for item in source_items:
        if item.sentiment_direction not in ("home", "away"):
            continue
        credibility = float(item.source_credibility_weight or 0.3)
        w = credibility * recency_weight(item.published_at, now)
        weights[item.sentiment_direction] += w
        total_weight += w
        contributing_count += 1

    if total_weight == 0:
        return {
            "direction": None, "confidence": 0.0, "raw_confidence": 0.0,
            "source_count": len(source_items), "contributing_count": 0,
        }

    direction = "home" if weights["home"] >= weights["away"] else "away"
    raw_confidence = max(weights["home"], weights["away"]) / total_weight

    shrink_factor = min(1.0, contributing_count / min_sources_for_full_confidence)
    shrunk_confidence = 0.5 + (raw_confidence - 0.5) * shrink_factor

    return {
        "direction": direction,
        "confidence": round(shrunk_confidence, 3),
        "raw_confidence": round(raw_confidence, 3),
        "source_count": len(source_items),
        "contributing_count": contributing_count,
    }
