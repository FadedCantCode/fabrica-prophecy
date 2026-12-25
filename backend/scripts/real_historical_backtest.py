"""
SUPERSEDED by season_backtest.py. Do not quote this script's accuracy.
Only 5 games, with standings taken from after they were played, and at least
one home team and some dates here do not match the season data.

Real historical backtest — 5 actual CPBL games (late June - early Aug 2026),
found via live search. Signals use ONLY context that predates each game
(streaks/form entering the game) — never that game's own play-by-play, which
would leak the answer. Sources cited per game.
"""

from dataclasses import dataclass, field


@dataclass
class Signal:
    direction: str
    credibility: float
    note: str


@dataclass
class Game:
    label: str
    home: str
    away: str
    actual_result: str  # 'home' or 'away'
    signals: list = field(default_factory=list)
    source: str = ""


games = [
    Game(
        label="G1: 中信兄弟 vs 味全龍 (~7/31)",
        home="中信兄弟", away="味全龍", actual_result="away",
        source="ltn.com.tw, sportsv.net/articles/127870",
        signals=[
            Signal("away", 0.80, "味全龍 enters on an 8-game win streak specifically vs 兄弟"),
            Signal("away", 0.80, "中信兄弟's season-wide form has collapsed (win rate ~58%→<40%)"),
        ],
    ),
    Game(
        label="G2: 樂天桃猿 vs 中信兄弟 (~7/31)",
        home="樂天桃猿", away="中信兄弟", actual_result="away",
        source="sportsv.net/articles/127868",
        signals=[
            Signal("home", 0.75, "樂天桃猿 enters this game on a winning streak"),
        ],
    ),
    Game(
        label="G3: 富邦悍將 vs 台鋼雄鷹 (~7/31)",
        home="富邦悍將", away="台鋼雄鷹", actual_result="home",
        source="udn.com/news/story/7001/9663918",
        signals=[
            Signal("away", 0.70, "富邦 enters on a 4-game losing streak (incl. 5-game home skid)"),
        ],
    ),
    Game(
        label="G4: 統一獅 vs 富邦悍將 (7/17)",
        home="統一獅", away="富邦悍將", actual_result="away",
        source="tw.tv.yahoo.com (鏡新聞), no clear pre-game form narrative found",
        signals=[],  # honestly: no usable pre-game signal turned up in search
    ),
    Game(
        label="G5: 富邦悍將 vs 統一獅 (6/30)",
        home="富邦悍將", away="統一獅", actual_result="home",
        source="udn.com/news/story/7001/9598785",
        signals=[
            Signal("home", 0.60, "富邦 riding franchise-best first-half form (34-26) into the finale"),
        ],
    ),
]


def recency_weight():
    return 0.5  # all signals treated as ~game-day-adjacent; recency isn't the variable under test here


def raw_score(signals):
    if not signals:
        return None, 0.0, 0
    w = {"home": 0.0, "away": 0.0}
    for s in signals:
        w[s.direction] += s.credibility * recency_weight()
    total = w["home"] + w["away"]
    direction = "home" if w["home"] >= w["away"] else "away"
    confidence = max(w["home"], w["away"]) / total if total else 0.0
    return direction, confidence, len(signals)


def shrunk_score(signals, min_sources_for_full_confidence=5):
    """
    Fix for the overconfidence problem: shrink confidence toward 50%
    when there are few independent signals. With 1 signal, raw formula
    always outputs 100% confidence regardless of whether that one signal
    is reliable — that's the bug this addresses.
    """
    direction, raw_conf, n = raw_score(signals)
    if direction is None:
        return None, 0.0, n
    shrink_factor = min(1.0, n / min_sources_for_full_confidence)
    adjusted = 0.5 + (raw_conf - 0.5) * shrink_factor
    return direction, adjusted, n


if __name__ == "__main__":
    print(f"{'Game':<38}{'Pred (raw)':<14}{'Pred (shrunk)':<16}{'Actual':<8}{'Raw ✓?':<8}")
    print("-" * 90)

    raw_correct, raw_total = 0, 0
    for g in games:
        direction, raw_conf, n = raw_score(g.signals)
        _, shrunk_conf, _ = shrunk_score(g.signals)

        if direction is None:
            print(f"{g.label:<38}{'no data':<14}{'no data':<16}{g.actual_result:<8}{'abstained':<8}")
            continue

        correct = direction == g.actual_result
        raw_total += 1
        raw_correct += int(correct)

        raw_str = f"{direction} {raw_conf*100:.0f}%"
        shrunk_str = f"{direction} {shrunk_conf*100:.0f}%"
        print(f"{g.label:<38}{raw_str:<14}{shrunk_str:<16}{g.actual_result:<8}{'YES' if correct else 'NO':<8}")

    print("-" * 90)
    print(f"Raw formula: {raw_correct}/{raw_total} correct ({raw_correct/raw_total*100:.0f}%) on games where a prediction was made")
    print("\nNote: every wrong call above was made at 100% raw confidence (single-signal games always")
    print("hit 100% under the raw formula, regardless of whether that signal held up). The shrunk")
    print("version pulls those toward 50-70% instead — still directionally the same call, but honest")
    print("about how little evidence backed it.")
