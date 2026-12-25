"""
Model v2: walk-forward logistic model on results-only features.

Features, penalty and warm-up were fixed before the first run. The model is refitted
before every game day on earlier games only, then compared with the existing models
on the same games.
"""
import csv, json, math
from collections import defaultdict, deque
import season_backtest as sb

START = 60      # earlier games needed before the first fit
L2 = 20.0


def features(h, a, h2h):
    pg = lambda t: (t["rf"] - t["ra"]) / (t["g"] + 30)          # shrunk run margin
    rec = lambda t: sum(t["last"]) / (len(t["last"]) + 10)       # last-10 margin
    rest = lambda t: t["rest"]
    return [(h["elo"] - a["elo"]) / 50, pg(h) - pg(a), rec(h) - rec(a), h2h / 5, rest(h) - rest(a), 1.0]


def fit(X, y):
    w = [0.0] * len(X[0])
    for _ in range(200):
        g = [L2 * v for v in w]
        for x, t in zip(X, y):
            e = 1 / (1 + math.exp(-sum(p * q for p, q in zip(w, x)))) - t
            for i, v in enumerate(x): g[i] += e * v
        w = [p - 0.01 * q for p, q in zip(w, g)]
    return w


def run():
    from datetime import date
    T = defaultdict(lambda: dict(rf=0, ra=0, g=0, n=0, elo=1500.0, last=deque(maxlen=10), day=None, rest=0))
    H = defaultdict(int); days = defaultdict(list); X, Y, out = [], [], []
    for g in csv.DictReader(sb.DATA.open(encoding="utf-8")): days[g["date"]].append(g)
    for d in sorted(days):
        D = date.fromisoformat(d); w = fit(X, Y) if len(X) >= START else None; todo = []
        for g in days[d]:
            h, a = T[g["home"]], T[g["away"]]
            for t in (h, a): t["rest"] = min((D - t["day"]).days, 3) if t["day"] else 0
            x = features(h, a, H[g["home"], g["away"]])
            hs, as_ = int(g["home_score"]), int(g["away_score"])
            p = 1 / (1 + math.exp(-sum(i * j for i, j in zip(w, x)))) if w else 0.5
            elo = 1 / (1 + 10 ** ((a["elo"] - h["elo"]) / 400))
            out.append(dict(date=d, home=g["home"], away=g["away"], hs=hs, as_=as_, n=min(h["n"], a["n"]), p=p, elo=elo))
            todo.append((g, h, a, x, hs, as_, elo))
        for g, h, a, x, hs, as_, elo in todo:
            r = .5 if hs == as_ else float(hs > as_)
            if r != .5: X.append(x); Y.append(r)
            H[g["home"], g["away"]] += (r > .5) - (r < .5); H[g["away"], g["home"]] -= (r > .5) - (r < .5)
            h["elo"] += 6 * (r - elo); a["elo"] -= 6 * (r - elo)
            for t, s, o in ((h, hs, as_), (a, as_, hs)):
                t["rf"] += s; t["ra"] += o; t["g"] += 1; t["n"] += s != o; t["last"].append(s - o); t["day"] = D
    return out


if __name__ == "__main__":
    rows = [r for r in run() if r["hs"] != r["as_"] and r["n"] >= sb.WARMUP]
    for k in ("p", "elo"):
        c = sum((r[k] > .5) == (r["hs"] > r["as_"]) for r in rows)
        b = sum((r[k] - (r["hs"] > r["as_"])) ** 2 for r in rows) / len(rows)
        print({"p": "v2 logistic", "elo": "Elo"}[k], f"{c}/{len(rows)} = {c/len(rows):.1%}  range {'-'.join(f'{x:.1%}' for x in sb.wilson(c, len(rows)))}  Brier {b:.4f} (coin flip 0.2500)")
