"""
Seeds the database with sample matches. Uses the SAME real, search-sourced
signals from backend/scripts/real_ingestion_demo.py for one match (中信兄弟 vs
味全龍), plus a couple of additional matches with representative mock signals
so the match list isn't empty. Swap this out for ingestion_connectors.py once
real API keys are configured — this script exists to make the backend testable
right now without them.
"""

from datetime import datetime, timedelta, timezone

from .database import Base, engine, SessionLocal
from .models import Match, SourceItem, SourceCredibility

Base.metadata.create_all(bind=engine)


def seed():
    db = SessionLocal()
    now = datetime.now(timezone.utc)

    # Clear existing data for idempotent re-seeding
    db.query(SourceItem).delete()
    db.query(Match).delete()
    db.query(SourceCredibility).delete()
    db.commit()

    # --- Match 1: real signals from live search (see real_ingestion_demo.py) ---
    m1 = Match(
        sport="CPBL",
        home_team="中信兄弟",
        away_team="味全龍",
        starts_at=now + timedelta(hours=6),
        status="upcoming",
    )
    db.add(m1)
    db.flush()

    real_signals = [
        dict(
            platform="news", direction="away", credibility=0.85,
            hours_ago=6, author="自由體育 (ltn.com.tw)",
            url="https://sports.ltn.com.tw/news/breakingnews/5525570",
            excerpt=("味全龍 has now beaten 中信兄弟 nine straight times, most recently "
                      "winning 4-1 behind a strong start from their pitcher."),
        ),
        dict(
            platform="news", direction="away", credibility=0.80,
            hours_ago=96, author="聯合新聞網 (udn.com)",
            url="https://udn.com/news/story/122629/9656701",
            excerpt=("中信兄弟's team performance has collapsed this season: win rate "
                      "fell from ~58% to under 40%, scoring dropped from 4.46 to 3.6 "
                      "runs/game."),
        ),
        dict(
            platform="news", direction="home", credibility=0.40,
            hours_ago=1900, author="聯合新聞網 (udn.com)",
            url="https://udn.com/news/story/7001/9507093",
            excerpt=("Earlier this season 中信兄弟 shut out 統一獅 1-0 — shows the team "
                      "can still play well, though about a different opponent."),
        ),
    ]

    for s in real_signals:
        db.add(SourceItem(
            match_id=m1.id,
            platform=s["platform"],
            source_url=s["url"],
            author_handle=s["author"],
            content_excerpt=s["excerpt"],
            published_at=now - timedelta(hours=s["hours_ago"]),
            sentiment_direction=s["direction"],
            sentiment_strength=0.7,
            source_credibility_weight=s["credibility"],
        ))

    # --- Matches 2-3: representative mock signals so the list has more than one row ---
    m2 = Match(
        sport="CPBL", home_team="統一7-ELEVEn獅", away_team="富邦悍將",
        starts_at=now + timedelta(hours=8), status="upcoming",
    )
    m3 = Match(
        sport="CPBL", home_team="台鋼雄鷹", away_team="樂天桃猿",
        starts_at=now + timedelta(days=1), status="upcoming",
    )
    db.add_all([m2, m3])
    db.flush()

    db.add(SourceItem(
        match_id=m2.id, platform="twitter",
        source_url="https://x.com/example/status/1", author_handle="@example_fan",
        content_excerpt="客隊主力今天輪休，戰力打折", published_at=now - timedelta(hours=5),
        sentiment_direction="away", sentiment_strength=0.5, source_credibility_weight=0.3,
    ))
    db.add(SourceItem(
        match_id=m3.id, platform="news",
        source_url="https://example.com/news/1", author_handle="示範新聞來源",
        content_excerpt="近五戰對戰紀錄主隊佔優", published_at=now - timedelta(hours=40),
        sentiment_direction="home", sentiment_strength=0.6, source_credibility_weight=0.75,
    ))

    db.commit()
    print(f"Seeded {db.query(Match).count()} matches, {db.query(SourceItem).count()} source items.")
    db.close()


if __name__ == "__main__":
    seed()
