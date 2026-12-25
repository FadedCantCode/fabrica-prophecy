"""
Full-season CPBL 2026 backtest (360 regular-season games, 3 ties).

No look-ahead: each prediction uses only games from EARLIER dates.
Model settings were fixed before the first run and were not tuned on the results.

Data: backend/data/cpbl_2026_games.csv, compiled from b-aseball.tw/cpbl/games and
tw.tips/saiguo. Rebuilt W-L-T, runs for and runs against match the published final
standings for all six teams (checked below).
"""
import csv, math, random
from collections import defaultdict
from pathlib import Path

DATA = Path(__file__).resolve().parents[1] / "data" / "cpbl_2026_games.csv"
WARMUP = 20          # both teams need this many earlier games for the main result
OFFICIAL = {         # W, L, T, runs for, runs against
    "味全龍": (67, 53, 0, 441, 371), "統一7-ELEVEn獅": (64, 55, 1, 450, 402),
    "富邦悍將": (59, 61, 0, 434, 458), "樂天桃猿": (57, 61, 2, 390, 443),
    "中信兄弟": (56, 62, 2, 509, 500), "台鋼雄鷹": (54, 65, 1, 456, 506)}


def log5(p, q):
    d = p + q - 2 * p * q
    return (p - p * q) / d if d else 0.5


def rate(t, prior=0):
    n = t["w"] + t["l"]
    return (t["w"] + prior / 2) / (n + prior) if n + prior else 0.5


def pyth(t, prior=100, e=1.83):
    a, b = (t["rf"] + prior) ** e, (t["ra"] + prior) ** e
    return a / (a + b)


def clip(p):
    return min(max(p, 0.01), 0.99)


# each returns P(home wins)
MODELS = {
    "Always home team": lambda h, a: 0.5 + 1e-9,
    "Better record": lambda h, a: 0.5 + 1e-9 * (1 if rate(h) >= rate(a) else -1),
    "Log5 (app today, +3.5% home)": lambda h, a: log5(clip(rate(h) + 0.035), clip(rate(a))),
    "Log5, cautious (30-game prior)": lambda h, a: log5(rate(h, 30), rate(a, 30)),
    "Run-based (Pythagorean)": lambda h, a: log5(pyth(h), pyth(a)),
    "Elo (K=6)": lambda h, a: 1 / (1 + 10 ** ((a["elo"] - h["elo"]) / 400)),
}


def wilson(k, n, z=1.96):
    p = k / n; d = 1 + z * z / n
    c = (p + z * z / (2 * n)) / d
    m = z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d
    return c - m, c + m


def run():
    T = defaultdict(lambda: dict(w=0, l=0, t=0, rf=0, ra=0, elo=1500.0))
    days = defaultdict(list)
    for g in csv.DictReader(DATA.open(encoding="utf-8")):
        days[g["date"]].append(g)
    out = []
    for d in sorted(days):
        for g in days[d]:                       # predict the whole day first
            h, a = T[g["home"]], T[g["away"]]
            hs, as_ = int(g["home_score"]), int(g["away_score"])
            if hs != as_:
                out.append(dict(date=d, y=int(hs > as_),
                    n=min(x["w"] + x["l"] for x in (h, a)),
                    p={k: f(h, a) for k, f in MODELS.items()}))
        for g in days[d]:                       # then learn the results
            h, a = T[g["home"]], T[g["away"]]
            hs, as_ = int(g["home_score"]), int(g["away_score"])
            r = 0.5 if hs == as_ else float(hs > as_)
            step = 6 * (r - 1 / (1 + 10 ** ((a["elo"] - h["elo"]) / 400)))
            h["elo"] += step; a["elo"] -= step
            for x, s, o in ((h, hs, as_), (a, as_, hs)):
                x["rf"] += s; x["ra"] += o
                x["w" if s > o else "l" if s < o else "t"] += 1
    for k, v in OFFICIAL.items():
        got = tuple(T[k][c] for c in ("w", "l", "t", "rf", "ra"))
        assert got == v, (k, got, v)
    return out


def report(rows, title):
    n = len(rows)
    print(f"\n{title}: {n} decided games, home won {sum(r['y'] for r in rows)/n:.1%}")
    print(f"{'model':<33}{'correct':>9}{'acc':>8}{'95% range':>16}{'Brier':>8}  gain vs 50/50 (95%)")
    rng = random.Random(1)
    idx = [[rng.randrange(n) for _ in range(n)] for _ in range(4000)]
    for m in MODELS:
        k = sum((r["p"][m] > 0.5) == bool(r["y"]) for r in rows)
        lo, hi = wilson(k, n)
        gain = [0.25 - (r["p"][m] - r["y"]) ** 2 for r in rows]
        bs = sorted(sum(gain[i] for i in s) / n for s in idx)
        print(f"{m:<33}{k:>5}/{n}{k/n:>8.1%}{lo:>9.1%}-{hi:.1%}{0.25-sum(gain)/n:>8.4f}"
              f"  {sum(gain)/n:+.4f} ({bs[100]:+.4f} to {bs[3899]:+.4f})")


def calibration(rows, m):
    print(f"\nCalibration, {m}")
    b = defaultdict(list)
    for r in rows:
        p = r["p"][m]; c = max(p, 1 - p)
        b["50-55" if c < .55 else "55-60" if c < .6 else "60-65" if c < .65 else "65+"].append((c, (p > .5) == bool(r["y"])))
    for k in sorted(b):
        v = b[k]; lo, hi = wilson(sum(x[1] for x in v), len(v))
        print(f"  said {sum(x[0] for x in v)/len(v):.1%}  got {sum(x[1] for x in v)/len(v):.1%}"
              f"  n={len(v)}  ({lo:.0%}-{hi:.0%})")


if __name__ == "__main__":
    rows = run()
    print("Data check: rebuilt standings match official for all 6 teams")
    main = [r for r in rows if r["n"] >= WARMUP]
    report(main, f"MAIN (both teams {WARMUP}+ decided games)")
    report(rows, "ALL GAMES")
    report([r for r in main if r["date"] < "2026-07-03"], "FIRST HALF after warm-up")
    report([r for r in main if r["date"] >= "2026-07-03"], "SECOND HALF")
    calibration(main, "Log5 (app today, +3.5% home)")
    calibration(main, "Log5, cautious (30-game prior)")
    print("\nBreak-even accuracy by decimal odds:", {o: f"{1/o:.1%}" for o in (1.65, 1.75, 1.85, 1.95)})
