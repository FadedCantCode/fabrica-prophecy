"""
Fabrica Prophecy — ingestion connectors (production skeleton).

This is what makes gathering automatic instead of someone running searches
by hand. Deploy this on your own server (not inside a chat session) with
real API credentials, and trigger fetch_all_signals() on a schedule —
e.g. every 30-60 min for upcoming matches, more frequently as game time nears.

Requires: pip install requests apscheduler
"""

import os
import requests
from datetime import datetime, timedelta

NEWS_API_KEY = os.environ.get("NEWS_API_KEY")        # e.g. NewsAPI.org, or a Taiwan-specific news API
X_BEARER_TOKEN = os.environ.get("X_BEARER_TOKEN")     # X API v2 bearer token


# ---------------------------------------------------------------------------
# News ingestion
# ---------------------------------------------------------------------------
def fetch_news_signals(team_names: list[str], match_id: str, hours_lookback=72):
    """
    Pulls recent news articles mentioning the given teams.
    Swap the endpoint/params for whichever news API you land on — NewsAPI.org
    has broad coverage but weak Traditional Chinese/Taiwan-source coverage;
    GDELT is free and has better regional coverage but a rougher API.
    """
    if not NEWS_API_KEY:
        raise RuntimeError("NEWS_API_KEY not set")

    query = " OR ".join(team_names)
    from_date = (datetime.utcnow() - timedelta(hours=hours_lookback)).isoformat()

    resp = requests.get(
        "https://newsapi.org/v2/everything",
        params={
            "q": query,
            "from": from_date,
            "language": "zh",
            "sortBy": "publishedAt",
            "apiKey": NEWS_API_KEY,
        },
        timeout=10,
    )
    resp.raise_for_status()
    articles = resp.json().get("articles", [])

    return [
        {
            "match_id": match_id,
            "platform": "news",
            "source_url": a["url"],
            "author_handle": a.get("source", {}).get("name"),
            "content_excerpt": (a.get("description") or "")[:280],  # short excerpt only
            "published_at": a.get("publishedAt"),
        }
        for a in articles
    ]


# ---------------------------------------------------------------------------
# X / Twitter ingestion
# ---------------------------------------------------------------------------
def fetch_twitter_signals(team_names: list[str], match_id: str, max_results=50):
    """
    X API v2 recent search. Note: paid tier and rate limits gate volume —
    check current X API pricing before sizing this to run frequently across
    many matches at once.
    """
    if not X_BEARER_TOKEN:
        raise RuntimeError("X_BEARER_TOKEN not set")

    query = " OR ".join(team_names) + " -is:retweet lang:zh"

    resp = requests.get(
        "https://api.x.com/2/tweets/search/recent",
        headers={"Authorization": f"Bearer {X_BEARER_TOKEN}"},
        params={
            "query": query,
            "max_results": max_results,
            "tweet.fields": "created_at,author_id,public_metrics",
        },
        timeout=10,
    )
    resp.raise_for_status()
    tweets = resp.json().get("data", [])

    return [
        {
            "match_id": match_id,
            "platform": "twitter",
            "source_url": f"https://x.com/i/status/{t['id']}",
            "author_handle": t["author_id"],  # resolve to @handle via a separate users lookup call
            "content_excerpt": t["text"][:280],
            "published_at": t.get("created_at"),
        }
        for t in tweets
    ]


# ---------------------------------------------------------------------------
# Sentiment/direction tagging — placeholder
# ---------------------------------------------------------------------------
def tag_direction_and_sentiment(item: dict, home_team: str, away_team: str):
    """
    Placeholder classifier. Real version should be a fine-tuned classifier
    or an LLM call — this keyword approach is only here so the pipeline
    runs end-to-end; it is NOT accurate enough to ship.

    Returns the item with sentiment_direction and sentiment_strength added.
    """
    text = item["content_excerpt"]
    home_mentions = text.count(home_team)
    away_mentions = text.count(away_team)

    if home_mentions == away_mentions:
        item["sentiment_direction"] = "neutral"
        item["sentiment_strength"] = 0.0
    else:
        item["sentiment_direction"] = "home" if home_mentions > away_mentions else "away"
        item["sentiment_strength"] = 0.5  # placeholder — replace with real confidence from classifier

    return item


# ---------------------------------------------------------------------------
# Orchestration — call this from your scheduler
# ---------------------------------------------------------------------------
def fetch_all_signals(match_id: str, home_team: str, away_team: str):
    teams = [home_team, away_team]
    signals = []

    try:
        signals += fetch_news_signals(teams, match_id)
    except Exception as e:
        print(f"[warn] news ingestion failed: {e}")

    try:
        signals += fetch_twitter_signals(teams, match_id)
    except Exception as e:
        print(f"[warn] twitter ingestion failed: {e}")

    signals = [tag_direction_and_sentiment(s, home_team, away_team) for s in signals]
    return signals


# ---------------------------------------------------------------------------
# Example scheduler wiring (APScheduler) — run this as a long-lived process
# on your server, not inside a chat session
# ---------------------------------------------------------------------------
if __name__ == "__main__":
    from apscheduler.schedulers.blocking import BlockingScheduler

    def job():
        # In production, pull the list of upcoming matches from your DB
        # instead of hardcoding one match here.
        signals = fetch_all_signals(match_id="demo-1", home_team="中信兄弟", away_team="味全龍")
        print(f"Fetched {len(signals)} new signals")
        # TODO: insert into source_items table, then trigger score recompute

    scheduler = BlockingScheduler()
    scheduler.add_job(job, "interval", minutes=30)
    print("Starting ingestion scheduler (every 30 min). Ctrl+C to stop.")
    scheduler.start()
