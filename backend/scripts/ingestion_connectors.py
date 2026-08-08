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
# Sentiment/direction tagging — Gemini free tier (primary) + Claude Haiku (fallback)
# ---------------------------------------------------------------------------
import json
import anthropic       # pip install anthropic
from google import genai  # pip install google-genai

_claude_client = anthropic.Anthropic()          # reads ANTHROPIC_API_KEY from env
_gemini_client = genai.Client()                  # reads GEMINI_API_KEY from env

TAGGING_PROMPT = """你是一個運動新聞分析員。閱讀以下這則新聞標題或社群貼文，判斷它比較支持哪一隊獲勝，以及支持強度。

比賽對戰：{home_team}（主場）vs {away_team}（客場）
內容：「{text}」

請只回傳 JSON，不要有其他文字：
{{"direction": "home" | "away" | "neutral", "strength": 0.0 到 1.0 之間的數字, "reasoning": "一句話說明"}}

direction 代表這則內容比較支持哪一隊贏球（不是比較喜歡哪一隊，而是暗示哪一隊比較可能贏）。
strength 代表這個判斷的明確程度：0.9+ 表示內容直接明確指出某隊優勢（例如「先發投手受傷」），
0.3-0.5 表示間接或情緒性的暗示（例如「今天感覺會贏」），0.0 表示內容跟誰會贏無關或無法判斷。
如果內容與比賽勝負無關，direction 請填 "neutral"，strength 填 0。"""


def _parse_tagging_response(raw: str) -> dict:
    raw = raw.strip().replace("```json", "").replace("```", "").strip()
    return json.loads(raw)


def _tag_with_gemini(text: str, home_team: str, away_team: str) -> dict:
    """Free tier: Gemini 2.5 Flash-Lite. ~1,000-1,500 requests/day at $0,
    no credit card. This comfortably covers CPBL-only volume (~54/day)."""
    prompt = TAGGING_PROMPT.format(home_team=home_team, away_team=away_team, text=text)
    response = _gemini_client.models.generate_content(
        model="gemini-2.5-flash-lite",
        contents=prompt,
    )
    return _parse_tagging_response(response.text)


def _tag_with_claude(text: str, home_team: str, away_team: str) -> dict:
    """Fallback: Claude Haiku. Costs ~$1/month at this volume — used only
    when Gemini's free tier is unavailable (rate limit, outage), so paying
    users aren't blocked by a free-tier-only pipeline stalling."""
    prompt = TAGGING_PROMPT.format(home_team=home_team, away_team=away_team, text=text)
    response = _claude_client.messages.create(
        model="claude-haiku-4-5-20251001",
        max_tokens=200,
        messages=[{"role": "user", "content": prompt}],
    )
    return _parse_tagging_response(response.content[0].text)


def tag_direction_and_sentiment(item: dict, home_team: str, away_team: str):
    """
    Tries the free Gemini tier first. Falls back to Claude Haiku (paid, ~$1/mo
    at this volume) only if Gemini fails — rate limit, outage, or malformed
    response. This keeps the pipeline at ~$0/month in the common case without
    letting a free-tier hiccup silently break signals for paying users.

    Returns the item with sentiment_direction, sentiment_strength, tagging_source,
    and a reasoning string added.
    """
    text = item["content_excerpt"]

    try:
        parsed = _tag_with_gemini(text, home_team, away_team)
        source = "gemini-2.5-flash-lite (free)"
    except Exception as gemini_error:
        try:
            parsed = _tag_with_claude(text, home_team, away_team)
            source = "claude-haiku-4-5 (fallback)"
        except Exception as claude_error:
            print(f"[warn] both taggers failed — gemini: {gemini_error} | claude: {claude_error}")
            item["sentiment_direction"] = "neutral"
            item["sentiment_strength"] = 0.0
            item["tagging_reasoning"] = "both taggers failed, defaulted to neutral"
            item["tagging_source"] = "none"
            return item

    item["sentiment_direction"] = parsed.get("direction", "neutral")
    item["sentiment_strength"] = float(parsed.get("strength", 0.0))
    item["tagging_reasoning"] = parsed.get("reasoning", "")
    item["tagging_source"] = source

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
