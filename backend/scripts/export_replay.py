"""Writes the season replay used by the website: frontend/src/season.json.
Every probability is Elo (K=6) from games before that day. See season_backtest.py."""
import json, shutil
from pathlib import Path
import model_v2, season_backtest as sb

ROOT = Path(__file__).resolve().parents[2]
names = list(sb.OFFICIAL)
rows = model_v2.run()
data = {"teams": names, "warmup": sb.WARMUP, "games": [
    [r["date"], names.index(r["away"]), names.index(r["home"]), r["as_"], r["hs"],
     round(r["elo"], 4), int(r["n"] >= sb.WARMUP)] for r in rows]}
c = [r for r in rows if r["n"] >= sb.WARMUP and r["hs"] != r["as_"]]
ok = sum((r["elo"] > .5) == (r["hs"] > r["as_"]) for r in c)
assert (ok, len(c)) == (156, 296), (ok, len(c))
(ROOT / "frontend/src/season.json").write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
shutil.copy(sb.DATA, ROOT / "frontend/public/cpbl_2026_games.csv")
mx = max(max(r["elo"], 1 - r["elo"]) for r in c)
print(len(rows), "games", ok, len(c), f"max confidence {mx:.1%}", "calls >=55%:", sum(max(r['elo'],1-r['elo'])>=.55 for r in c))
for lo, hi in ((.5,.52),(.52,.55),(.55,.7)):
    b=[r for r in c if lo <= max(r['elo'],1-r['elo']) < hi]
    print(lo,hi,len(b),f"{sum((r['elo']>.5)==(r['hs']>r['as_']) for r in b)/len(b):.1%}")
