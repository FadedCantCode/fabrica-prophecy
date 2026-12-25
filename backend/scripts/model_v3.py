"""
Model v3: Elo + starting pitchers + last season's hitting, tested on seasons it never saw.

    python3 backend/scripts/model_v3.py dev      --games GAMES.csv --opendata cpbl-opendata/CPBL
    python3 backend/scripts/model_v3.py holdout  --games GAMES.csv --opendata cpbl-opendata/CPBL

Rules (see backend/docs/model-v3-protocol.md):
- Every input for a game day is computed before any of that day's results are applied.
- Season statistics (FIP, OPS) come only from seasons before the game's season.
- Weights for a season are fitted on earlier seasons only.
- Settings and confidence cutoffs were chosen on 2009-2023. 2024-2026 is the holdout.

The input data is not in this repository: see the protocol for sources and terms.
"""
import argparse, csv, math, random
from collections import defaultdict
from datetime import date
from pathlib import Path

DEV, HOLDOUT, FIRST_TRAIN = range(2009, 2024), range(2024, 2027), 1998
LAST_STATS_YEAR = 2024                 # newest season in cpbl-opendata
ELO_K, ELO_CARRY, ELO_HOME = 8, 0.4, 20
SP_DECAY, SP_PRIOR, FIP_PRIOR_IP = 0.95, 8, 60
L2 = 100.0                             # on standardised inputs
TIERS = {"top 20%": 0.20, "top 10%": 0.10, "top 5%": 0.05}   # share of dev games
NAMES = ["elo", "starter_form", "starter_fip", "ops_last_season"]


def num(x):
    return float(x or 0)


def innings(x):                        # baseball notation: 5.2 means 5 and 2/3
    whole = int(num(x))
    return whole + (num(x) - whole) * 10 / 3


def load_games(path):
    with open(path, encoding="utf-8") as fh:
        g = [r for r in csv.DictReader(fh)
             if r["kind_code"] == "A" and r["present_status"] == "1" and r["home_score"] != ""]
    return sorted(g, key=lambda r: (r["game_date"], int(r["game_sno"])))


def load_fip(root, year):
    """Each pitcher's FIP minus the league's, shrunk toward 0 for small samples."""
    tot = defaultdict(lambda: [0.0] * 4)
    with open(root / "pitchings" / f"{year}.csv", encoding="utf-8") as fh:
        for r in csv.DictReader(fh):
            for i, v in enumerate((innings(r["IP"]), num(r["HR"]), num(r["BB"]) + num(r["HBP"]), num(r["SO"]))):
                tot[r["ID"]][i] += v
    fip = lambda t: (13 * t[1] + 3 * t[2] - 2 * t[3]) / t[0]
    league = fip([sum(t[i] for t in tot.values()) for i in range(4)])
    return {k: t[0] / (t[0] + FIP_PRIOR_IP) * (fip(t) - league) for k, t in tot.items() if t[0] > 0}


def load_ops(root, year):
    """Each team's OPS minus the average team's."""
    tot = defaultdict(lambda: [0.0] * 4)
    with open(root / "battings" / f"{year}.csv", encoding="utf-8") as fh:
        for r in csv.DictReader(fh):
            h, bb = num(r["H"]), num(r["BB"]) + num(r["HBP"])
            tb = h + num(r["2B"]) + 2 * num(r["3B"]) + 3 * num(r["HR"])
            for i, v in enumerate((h + bb, num(r["PA"]), tb, num(r["AB"]))):
                tot[r["Team ID"][:3]][i] += v
    ops = {k: t[0] / t[1] + t[2] / t[3] for k, t in tot.items() if t[3] > 1000}
    mean = sum(ops.values()) / len(ops)
    return {k: v - mean for k, v in ops.items()}


def build(games, root, last_year):
    """One row per decided game, up to last_year. Later seasons are never read."""
    games = [g for g in games if int(g["game_date"][:4]) <= last_year]
    stats = {}
    elo = defaultdict(lambda: 1500.0)
    sp = defaultdict(lambda: [0.0, 0.0])          # decayed adjusted runs, decayed starts
    offence = defaultdict(float)
    league, season, rows = 4.8, None, []
    days = defaultdict(list)
    for g in games:
        days[g["game_date"]].append(g)
    for day in sorted(days):
        year = int(day[:4])
        if year != season:
            season = year
            for t in elo:
                elo[t] = 1500 + ELO_CARRY * (elo[t] - 1500)
            py = min(year - 1, LAST_STATS_YEAR)
            if py >= 1990 and py not in stats:
                stats[py] = (load_fip(root, py), load_ops(root, py))
            fip, ops = stats.get(py, ({}, {}))
        parsed = [(g, g["home_team_code"][:3], g["away_team_code"][:3], g["home_starter_id"],
                   g["away_starter_id"], int(g["home_score"]), int(g["away_score"])) for g in days[day]]
        form = lambda p: sp[p][0] / (sp[p][1] + SP_PRIOR)
        for g, h, a, hp, ap, hs, as_ in parsed:   # predict the whole day first
            if hs != as_:
                rows.append(dict(date=day, year=year, home=h, away=a, y=int(hs > as_), x=[
                    (elo[h] - elo[a]) / 100, form(ap) - form(hp),
                    fip.get(ap, 0.0) - fip.get(hp, 0.0), 10 * (ops.get(h, 0.0) - ops.get(a, 0.0))]))
        for g, h, a, hp, ap, hs, as_ in parsed:   # then learn the results
            exp = 1 / (1 + 10 ** ((elo[a] - elo[h] - ELO_HOME) / 400))
            res = 0.5 if hs == as_ else float(hs > as_)
            step = ELO_K * (math.log(abs(hs - as_) + 1) / 1.1 if hs != as_ else 1) * (res - exp)
            elo[h] += step; elo[a] -= step
            league = 0.995 * league + 0.005 * (hs + as_) / 2
            for pid, allowed, opp in ((hp, as_, a), (ap, hs, h)):
                s = sp[pid]
                s[0] = s[0] * SP_DECAY + min(allowed, 10) - league - 0.5 * offence[opp]
                s[1] = s[1] * SP_DECAY + 1
            offence[h] = 0.97 * offence[h] + 0.03 * (hs - league)
            offence[a] = 0.97 * offence[a] + 0.03 * (as_ - league)
    return rows


def solve(A, b):
    n = len(b); M = [r[:] + [v] for r, v in zip(A, b)]
    for i in range(n):
        p = max(range(i, n), key=lambda r: abs(M[r][i])); M[i], M[p] = M[p], M[i]
        for r in range(n):
            if r != i:
                f = M[r][i] / M[i][i]
                M[r] = [x - f * y for x, y in zip(M[r], M[i])]
    return [M[i][n] / M[i][i] for i in range(n)]


def sigmoid(z):
    return 1 / (1 + math.exp(-z))


def fit(rows):
    """Ridge logistic regression (Newton). Returns a function x -> P(home wins)."""
    k, n = len(NAMES), len(rows)
    mu = [sum(r["x"][i] for r in rows) / n for i in range(k)]
    sd = [math.sqrt(sum((r["x"][i] - mu[i]) ** 2 for r in rows) / n) or 1.0 for i in range(k)]
    z = lambda x: [(x[i] - mu[i]) / sd[i] for i in range(k)] + [1.0]
    X, w = [z(r["x"]) for r in rows], [0.0] * (k + 1)
    pen = [L2] * k + [0.0]                        # the home-field term is not shrunk
    for _ in range(12):
        g = [p * v for p, v in zip(pen, w)]
        H = [[pen[i] if i == j else 0.0 for j in range(k + 1)] for i in range(k + 1)]
        for x, r in zip(X, rows):
            p = sigmoid(sum(a * b for a, b in zip(w, x))); v = p * (1 - p)
            for i in range(k + 1):
                g[i] += (p - r["y"]) * x[i]
                for j in range(k + 1):
                    H[i][j] += v * x[i] * x[j]
        w = [a - b for a, b in zip(w, solve(H, g))]
    model = lambda x: sigmoid(sum(a * b for a, b in zip(w, z(x))))
    model.weights = dict(zip(NAMES + ["home"], w))
    return model


def walk_forward(rows, years):
    out = []
    for y in years:
        m = fit([r for r in rows if FIRST_TRAIN <= r["year"] < y])
        out += [dict(r, p=m(r["x"])) for r in rows if r["year"] == y]
    return out


def wilson(k, n, z=1.96):
    p, d = k / n, 1 + z * z / n
    c = (p + z * z / (2 * n)) / d
    m = z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d
    return c - m, c + m


def hit(r):
    return (r["p"] > 0.5) == bool(r["y"])


def line(name, rows):
    n = len(rows)
    if not n:
        return print(f"{name:<24} no games")
    k = sum(map(hit, rows)); lo, hi = wilson(k, n)
    said = sum(max(r["p"], 1 - r["p"]) for r in rows) / n
    print(f"{name:<24}{k:>5}/{n:<5}{k/n:>7.1%}  95% range {lo:.1%}-{hi:.1%}  model said {said:.1%}")


def report(rows, cutoffs):
    n = len(rows); home = sum(r["y"] for r in rows)
    line("All games", rows)
    for y in sorted({r["year"] for r in rows}):
        line(f"  {y}", [r for r in rows if r["year"] == y])
    lo, hi = wilson(home, n)
    print(f"{'Always pick home':<24}{home:>5}/{n:<5}{home/n:>7.1%}  95% range {lo:.1%}-{hi:.1%}")
    gain = [0.25 - (r["p"] - r["y"]) ** 2 for r in rows]
    rng = random.Random(1)
    bs = sorted(sum(rng.choices(gain, k=n)) / n for _ in range(4000))
    print(f"Brier {0.25 - sum(gain)/n:.4f} (coin flip 0.2500), gain {sum(gain)/n:+.4f} ({bs[100]:+.4f} to {bs[3899]:+.4f})")
    for name, c in cutoffs.items():
        line(f"{name} (said >= {c:.1%})", [r for r in rows if max(r["p"], 1 - r["p"]) >= c])


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("split", choices=["dev", "holdout"])
    ap.add_argument("--games", required=True)
    ap.add_argument("--opendata", required=True, type=Path)
    a = ap.parse_args()
    games = load_games(a.games)
    dev = walk_forward(build(games, a.opendata, max(DEV)), DEV)
    conf = sorted((max(r["p"], 1 - r["p"]) for r in dev), reverse=True)
    cutoffs = {k: conf[int(len(conf) * s) - 1] for k, s in TIERS.items()}
    if a.split == "dev":
        print("DEV 2009-2023, walk-forward (settings and cutoffs were chosen here)")
        return report(dev, cutoffs)
    print("HOLDOUT 2024-2026, cutoffs fixed on 2009-2023")
    report(walk_forward(build(games, a.opendata, max(HOLDOUT)), HOLDOUT), cutoffs)


if __name__ == "__main__":
    main()
