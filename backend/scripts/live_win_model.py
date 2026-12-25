"""
Live win chance from inning, half and score, at the start of a half-inning.

    python3 backend/scripts/live_win_model.py 8 top 3                    # home leads by 3, start of the 8th
    python3 backend/scripts/live_win_model.py correction --reports DIR   # fit SLOPE on Korean and US games
    python3 backend/scripts/live_win_model.py table --reports DIR --games GAMES.csv
    python3 backend/scripts/live_win_model.py replay --history DIR --games GAMES.csv --opendata DIR

Runs per half-inning follow a negative binomial whose mean and spread come from full-game scores.
The rest of the game is then worked out exactly, inning by inning. Outs and runners are not modelled.
Ties after 12 innings count as half a win. SLOPE corrects for leaders usually being the better team;
it is fitted on KBO and MLB games, never on CPBL games. See backend/docs/live-model.md for data and terms.
"""
import argparse, csv, json, math, re
from functools import lru_cache
from pathlib import Path

DATA = Path(__file__).resolve().parents[1] / "data" / "cpbl_2026_games.csv"
MAX_RUNS, LAST_INNING = 15, 12
SLOPE = 1.105


class LiveModel:
    def __init__(self, away_runs, home_edge=1.0):
        """away_runs: final away scores (the away side always bats nine). home_edge scales home scoring."""
        n = len(away_runs); mean = sum(away_runs) / n
        var = sum((x - mean) ** 2 for x in away_runs) / (n - 1)
        self.p = mean / var; self.r = mean * self.p / (1 - self.p) / 9
        self.away, self.home = self._dist(1.0), self._dist(home_edge)

    @classmethod
    def from_half_innings(cls, mean, var, home_edge=1.0):
        m = cls.__new__(cls)
        m.p = mean / var; m.r = mean * m.p / (1 - m.p)
        m.away, m.home = m._dist(1.0), m._dist(home_edge)
        return m

    def _dist(self, scale):
        r, m = self.r, self.r * (1 - self.p) / self.p * scale
        p = r / (r + m)
        d = [math.exp(math.lgamma(k + r) - math.lgamma(r) - math.lgamma(k + 1)) * p ** r * (1 - p) ** k
             for k in range(MAX_RUNS)]
        return [x / sum(d) for x in d]

    @lru_cache(maxsize=None)
    def home_win(self, inning, top, lead):
        """Chance the home team wins. lead = home minus away, at the start of this half-inning."""
        if top:
            if inning > LAST_INNING:
                return 0.5
            if inning > 9 and lead:
                return float(lead > 0)
            return sum(q * self.home_win(inning, False, lead - k) for k, q in enumerate(self.away))
        if inning >= 9 and lead > 0:
            return 1.0
        return sum(q * self.home_win(inning + 1, True, lead + k) for k, q in enumerate(self.home))


def stretch(p, slope=SLOPE):
    if p in (0.0, 1.0):
        return p
    return 1 / (1 + math.exp(-slope * math.log(p / (1 - p))))


def edge_for(away_runs, target):
    """Home scoring edge that gives the target pre-game home win chance."""
    lo, hi = 0.5, 2.0
    for _ in range(25):
        mid = (lo + hi) / 2
        lo, hi = (mid, hi) if stretch(LiveModel(away_runs, mid).home_win(1, True, 0)) < target else (lo, mid)
    return (lo + hi) / 2


def wilson(p, n, z=1.96):
    d = 1 + z * z / n; c = (p + z * z / (2 * n)) / d
    m = z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d
    return c - m, c + m


def page(reports, name):
    return (Path(reports) / name).read_text(encoding="utf-8")


def starts(reports, league):
    """(n, inning, top, home lead, home win rate) at the start of half-innings in the 7th and 8th."""
    text = page(reports, f"{league}-win-expectancy-matrix.html")
    for c in json.loads(re.search(r'id="report-data"[^>]*>(.*?)</script>', text, re.S).group(1))["cells"]:
        if c["inningBucket"] in ("7", "8") and c["outs"] == c["baseCode"] == 0 and c["scoreDiffBucket"]:
            top = c["battingSide"] == "1"
            yield (c["n"], int(c["inningBucket"]), top, c["scoreDiffBucket"] * (-1 if top else 1),
                   1 - c["winRate"] if top else c["winRate"])


def correction(reports):
    data = {}
    for league in ("kbo", "mlb"):
        n = s = q = 0
        for y in range(2023, 2027):               # runs from "nobody on, nobody out" to the end of the half
            text = re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", page(reports, f"{league}-re24-matrix-{y}.html")))
            m = re.search(r"0 出局 空壘 ([\d.]+) ([\d.]+) ([\d,]+)", text)
            mean, sd, k = float(m[1]), float(m[2]), int(m[3].replace(",", ""))
            n += k; s += k * mean; q += k * (sd * sd + mean * mean)
        model = LiveModel.from_half_innings(s / n, q / n - (s / n) ** 2, 1.04)
        data[league] = [(k, model.home_win(i, t, d), w) for k, i, t, d, w in starts(reports, league)]
    loss = lambda rows, b: -sum(k * (w * math.log(stretch(p, b)) + (1 - w) * math.log(1 - stretch(p, b))) for k, p, w in rows)
    for name, rows in (*data.items(), ("both", data["kbo"] + data["mlb"])):
        print(f"{name}: slope {min((1 + i / 200 for i in range(-60, 161)), key=lambda b: loss(rows, b)):.3f} from {sum(r[0] for r in rows)} situations")


def past_scores(games, first, last):
    with open(games, encoding="utf-8") as fh:
        rows = [r for r in csv.DictReader(fh) if r["kind_code"] == "A" and first <= int(r["year"]) <= last
                and r["present_status"] == "1" and r["home_score"]]
    home = sum(0.5 if r["home_score"] == r["away_score"] else int(r["home_score"]) > int(r["away_score"]) for r in rows)
    return [int(r["away_score"]) for r in rows], home / len(rows)


def table(reports, games):
    away, pct = past_scores(games, 2018, 2022)
    model = LiveModel(away, edge_for(away, pct))
    print(f"CPBL 2023-2026, start of a half-inning. Fitted on {len(away)} games of 2018-2022, corrected with slope {SLOPE}")
    print(f"{'situation':<26}{'n':>6}{'leader won':>12}{'95% range':>15}{'model':>8}{'uncorrected':>13}")
    groups = {}
    for n, inn, top, lead, w in starts(reports, "cpbl"):
        h = model.home_win(inn, top, lead); s = stretch(h)
        flip = lambda v: v if lead > 0 else 1 - v
        half = f"{'top' if top else 'bottom'} {inn}"
        for key in (f"{half}, lead of {abs(lead)}{'+' if abs(lead) == 5 else ''}", f"{half}, any lead"):
            t = groups.setdefault((inn, not top, "any" in key, key), [0, 0, 0, 0])
            for i, v in enumerate((1, flip(w), flip(s), flip(h))):
                t[i] += n * v
    for (_, _, _, key), (n, w, s, h) in sorted(groups.items()):
        lo, hi = wilson(w / n, n)
        print(f"{key:<26}{n:>6}{w/n:>12.1%}{lo:>9.0%}-{hi:.0%}{s/n:>8.1%}{h/n:>13.1%}")


def replay(history, games, opendata):
    """Score every 2026 game after each inning. Nothing is fitted on these games."""
    import model_v3 as v3
    away, pct = past_scores(games, 2018, 2025)
    pre = {(r["home"], r["away"], r["date"]): r["p"] for r in v3.walk_forward(v3.build(v3.load_games(games), Path(opendata), 2026), [2026])}
    grid = [0.6 + 0.05 * i for i in range(23)]
    models = [LiveModel(away, e) for e in grid]
    open_p = [stretch(m.home_win(1, True, 0)) for m in models]

    def live(p, inning, lead):                     # start of the inning, between the two nearest edges
        i = max(0, min(len(grid) - 2, sum(q < p for q in open_p) - 1))
        f = (p - open_p[i]) / (open_p[i + 1] - open_p[i])
        a, b = (stretch(m.home_win(inning, True, lead)) for m in models[i:i + 2])
        return a + f * (b - a)

    rows, used = [], 0
    for path in sorted(Path(history).glob("*.json")):
        g = json.loads(path.read_text(encoding="utf-8"))["Data"]["Game"]
        side = {k: {int(x["Seq"]): int(x["Score"]) for x in g[k]["InningScore"] if str(x["Score"]).isdigit()} for k in ("Visiting", "Home")}
        assert all(sum(side[k].values()) == int(g[k]["Score"]) for k in side), path
        h, a = int(g["Home"]["Score"]), int(g["Visiting"]["Score"])
        key = (g["Home"]["Team"]["Code"][:3], g["Visiting"]["Team"]["Code"][:3], g["PreExeDate"][:10])
        if h == a or key not in pre:
            continue
        used += 1
        for done in range(0, 9):
            if done and (done not in side["Home"] or done + 1 not in side["Visiting"]):
                continue
            lead = sum(side["Home"].get(i, 0) - side["Visiting"].get(i, 0) for i in range(1, done + 1))
            rows.append(dict(done=done, lead=lead, y=int(h > a), score=live(pct, done + 1, lead), full=live(pre[key], done + 1, lead)))
    print(f"CPBL 2026 replay: {used} decided games. Brier score: lower is better, a coin flip is 0.2500")
    print(f"{'after inning':<14}{'games':>6}{'model right':>13}{'95% range':>12}{'tied':>6}{'leader right':>14}{'score only':>12}{'Brier score only':>18}{'with pre-game v3':>18}")
    for d in range(0, 9):
        q = [r for r in rows if r["done"] == d]; n = len(q)
        ok = sum((r["full"] > 0.5) == bool(r["y"]) for r in q); lo, hi = wilson(ok / n, n)
        led = [r for r in q if r["lead"]]
        lead = f"{sum((r['lead'] > 0) == bool(r['y']) for r in led)/len(led):.1%}" if led else "-"
        b = [sum((r[k] - r["y"]) ** 2 for r in q) / n for k in ("score", "full")]
        print(f"{d or 'before game':<14}{n:>6}{ok/n:>13.1%}{lo:>7.0%}-{hi:.0%}{n-len(led):>6}{lead:>14}{sum((r['score'] > 0.5) == bool(r['y']) for r in q)/n:>12.1%}{b[0]:>18.4f}{b[1]:>18.4f}")
    print("\nWhen the model says X, how often is it right (after innings 1-8, several checks per game)")
    for lo, hi in ((.5, .6), (.6, .7), (.7, .8), (.8, .9), (.9, .95), (.95, 1.01)):
        q = [(max(r["full"], 1 - r["full"]), (r["full"] > 0.5) == bool(r["y"])) for r in rows if r["done"] and lo <= max(r["full"], 1 - r["full"]) < hi]
        print(f"  {lo:.0%}-{min(hi, 1):.0%}: said {sum(x for x, _ in q)/len(q):.1%}, right {sum(x for _, x in q)/len(q):.1%}, {len(q)} checks")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("what", help="an inning number, or correction / table / replay")
    ap.add_argument("half", nargs="?", choices=["top", "bottom"]); ap.add_argument("home_lead", nargs="?", type=int)
    ap.add_argument("--pregame", type=float, default=0.52, help="pre-game home win chance")
    for f in ("--games", "--reports", "--history", "--opendata"):
        ap.add_argument(f)
    a = ap.parse_args()
    if a.what == "correction":
        return correction(a.reports)
    if a.what == "table":
        return table(a.reports, a.games)
    if a.what == "replay":
        return replay(a.history, a.games, a.opendata)
    with DATA.open(encoding="utf-8") as fh:
        away = [int(r["away_score"]) for r in csv.DictReader(fh)]
    p = stretch(LiveModel(away, edge_for(away, a.pregame)).home_win(int(a.what), a.half == "top", a.home_lead))
    print(f"Home team wins {p:.1%}")


if __name__ == "__main__":
    main()
