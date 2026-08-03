"""
Fabrica Prophecy — real ingestion demo.

Unlike backtest_trust_score.py (synthetic data) and the UI prototype
(hand-typed mock array), the signals below were actually gathered just now
via live web search — not pre-written. This is what "finding info itself"
looks like end-to-end: real sources -> paraphrased signal -> same scoring
formula -> a real trust score.

In production this ingestion step would be an automated job (see
ingestion_connectors.py) hitting News/X APIs on a schedule, not a person
running searches. This script proves the *scoring half* of the pipeline
works correctly once it receives real signals, whatever gathers them.
"""

from dataclasses import dataclass


@dataclass
class RealSignal:
    direction: str              # 'home' (中信兄弟) or 'away' (味全龍)
    source_credibility: float   # 0-1
    hours_before_game: float
    source_name: str
    source_url: str
    paraphrased_summary: str


def recency_weight(hours_before_game, half_life_hours=24):
    return 0.5 ** (hours_before_game / half_life_hours)


def compute_trust_score(signals):
    if not signals:
        return None, 0.0, {}
    weights = {'home': 0.0, 'away': 0.0}
    total_weight = 0.0
    for s in signals:
        w = s.source_credibility * recency_weight(s.hours_before_game)
        weights[s.direction] += w
        total_weight += w
    direction = 'home' if weights['home'] >= weights['away'] else 'away'
    confidence = max(weights['home'], weights['away']) / total_weight if total_weight else 0.0
    return direction, confidence, weights


# ---------------------------------------------------------------------------
# Real signals gathered via web search on 2026-08-03, about the next time
# 中信兄弟 (home) and 味全龍 (away) meet. Content is paraphrased, not quoted.
# ---------------------------------------------------------------------------
signals = [
    RealSignal(
        direction="away",
        source_credibility=0.85,   # beat-reporter game recap, named starter/stats
        hours_before_game=6,
        source_name="自由體育 (ltn.com.tw)",
        source_url="https://sports.ltn.com.tw/news/breakingnews/5525570",
        paraphrased_summary=(
            "味全龍 has now beaten 中信兄弟 nine straight times, most recently winning "
            "4-1 behind a strong start from their pitcher, who improved to 9 wins on the season."
        ),
    ),
    RealSignal(
        direction="away",
        source_credibility=0.8,    # season-long statistical analysis piece
        hours_before_game=96,
        source_name="聯合新聞網 (udn.com)",
        source_url="https://udn.com/news/story/122629/9656701",
        paraphrased_summary=(
            "中信兄弟's team performance has collapsed this season: win rate fell from "
            "roughly 58% to under 40%, scoring dropped from 4.46 to 3.6 runs/game, runs "
            "allowed rose to 4.44/game, and home run production was roughly cut in half."
        ),
    ),
    RealSignal(
        direction="home",
        source_credibility=0.4,    # relevant to Brothers' form, but about a different opponent
        hours_before_game=1900,
        source_name="聯合新聞網 (udn.com)",
        source_url="https://udn.com/news/story/7001/9507093",
        paraphrased_summary=(
            "Earlier this season 中信兄弟 shut out 統一獅 1-0, extending their win streak "
            "against the Lions specifically to four games — shows the team can still play "
            "well, though this signal is about a different opponent and older."
        ),
    ),
]

if __name__ == "__main__":
    direction, confidence, weights = compute_trust_score(signals)
    label = "味全龍 (away)" if direction == "away" else "中信兄弟 (home)"

    print("=" * 60)
    print("TRUST SCORE — 中信兄弟 vs 味全龍 (next meeting)")
    print("=" * 60)
    print(f"Direction : {label}")
    print(f"Confidence: {confidence*100:.1f}%")
    print(f"Raw weights: home={weights['home']:.3f}  away={weights['away']:.3f}")
    print()
    print(f"Based on {len(signals)} real signals gathered via live search:")
    for i, s in enumerate(signals, 1):
        print(f"\n[{i}] {s.source_name} ({'favors ' + ('兄弟' if s.direction=='home' else '龍隊')}, "
              f"credibility {s.source_credibility:.2f})")
        print(f"    {s.paraphrased_summary}")
        print(f"    {s.source_url}")
