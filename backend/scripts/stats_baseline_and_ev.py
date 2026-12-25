"""
SUPERSEDED by season_backtest.py. Do not quote this script's accuracy.
Only 5 games, with standings taken from after they were played, and at least
one home team and some dates here do not match the season data.

Structured-stats baseline vs. the sentiment-based trust score, on the same
5 real games. Uses the Log5 method (Bill James) — standard sabermetric way
to estimate P(A beats B) from each team's overall win rate.

Season win rates are from real, dated standings (PTT/disp.cc, as of 2026-08-01,
just after these games) — see real_historical_backtest.py for game sourcing.
Approximation being made explicit: using each team's full-season rate as a
stand-in for their exact record entering that specific date (off by ~1-2
games at most, negligible effect on win rate).
"""

# Full-season win rates as of 2026-08-01 (source: PTT Baseball board via disp.cc)
SEASON_WIN_RATE = {
    "味全龍": 50 / 78,
    "富邦悍將": 41 / 77,
    "台鋼雄鷹": 39 / 77,
    "統一獅": 37 / 77,
    "樂天桃猿": 35 / 77,
    "中信兄弟": 26 / 76,
}

HOME_ADVANTAGE = 0.035  # ~standard sabermetric home-field boost, added to home team's Log5 prob


def log5(p_home, p_away, home_advantage=HOME_ADVANTAGE):
    """Bill James' Log5 formula, with a standard home-field adjustment."""
    p_home_adj = min(p_home + home_advantage, 0.99)
    num = p_home_adj - p_home_adj * p_away
    den = p_home_adj + p_away - 2 * p_home_adj * p_away
    return num / den if den != 0 else 0.5


games = [
    ("中信兄弟 vs 味全龍", "中信兄弟", "味全龍", "away"),
    ("樂天桃猿 vs 中信兄弟", "樂天桃猿", "中信兄弟", "away"),
    ("富邦悍將 vs 台鋼雄鷹", "富邦悍將", "台鋼雄鷹", "home"),
    ("統一獅 vs 富邦悍將", "統一獅", "富邦悍將", "away"),
    ("富邦悍將 vs 統一獅", "富邦悍將", "統一獅", "home"),
]

# Sentiment model results from real_historical_backtest.py (shrunk version)
sentiment_results = {
    "中信兄弟 vs 味全龍": ("away", 0.70),
    "樂天桃猿 vs 中信兄弟": ("home", 0.60),
    "富邦悍將 vs 台鋼雄鷹": ("away", 0.60),
    "統一獅 vs 富邦悍將": (None, 0.0),
    "富邦悍將 vs 統一獅": ("home", 0.60),
}

if __name__ == "__main__":
    print(f"{'Game':<24}{'Log5 pred':<16}{'Sentiment pred':<18}{'Actual':<8}{'Log5 ✓':<8}{'Sent ✓':<8}")
    print("-" * 90)

    log5_correct, sent_correct, total = 0, 0, 0
    for label, home, away, actual in games:
        p_home = log5(SEASON_WIN_RATE[home], SEASON_WIN_RATE[away])
        log5_direction = "home" if p_home >= 0.5 else "away"
        log5_conf = max(p_home, 1 - p_home)

        sent_direction, sent_conf = sentiment_results[label]

        total += 1
        log5_ok = log5_direction == actual
        log5_correct += int(log5_ok)
        sent_ok = sent_direction == actual if sent_direction else None
        if sent_ok:
            sent_correct += 1

        print(f"{label:<24}{log5_direction+' '+f'{log5_conf*100:.0f}%':<16}"
              f"{(sent_direction or 'no data')+' '+f'{sent_conf*100:.0f}%':<18}"
              f"{actual:<8}{'YES' if log5_ok else 'NO':<8}"
              f"{'YES' if sent_ok else ('N/A' if sent_ok is None else 'NO'):<8}")

    print("-" * 90)
    print(f"Log5 (pure stats):      {log5_correct}/{total} correct ({log5_correct/total*100:.0f}%)")
    print(f"Sentiment (shrunk):     {sent_correct}/4 correct on games with data ({sent_correct/4*100:.0f}%)")

    print("\n" + "=" * 90)
    print("EV CALCULATION — formula, using Log5 model probability against betting odds")
    print("=" * 90)
    print("""
EV per $1 staked = (model_probability x decimal_odds) - 1

Example using G1 (中信兄弟 vs 味全龍, Log5 gave 味全龍 ~68% to win):
  If 台灣運彩 paid decimal odds of 1.80 on 味全龍 (i.e. ~55.6% implied probability):
    EV = (0.68 x 1.80) - 1 = +0.224  ->  +22.4% expected return per $1 staked
  If instead the odds were only 1.40 (71.4% implied probability):
    EV = (0.68 x 1.40) - 1 = -0.048  ->  -4.8% -> NEGATIVE EV despite 味全龍 being favored

This is the actual mechanism: EV depends on your model's probability vs. what the
MARKET is already pricing in, not on how confident you are. A team can be correctly
favored and still be a bad bet if the odds already reflect that edge.

I don't have real 台灣運彩 historical odds for these 5 games to compute this for
real -- the numbers above are illustrative only, to show the formula works correctly.
Getting genuine EV requires wiring this to real odds data (台灣運彩 publishes odds
before each game; that's a real, gettable data source once ingestion is built).
""")
