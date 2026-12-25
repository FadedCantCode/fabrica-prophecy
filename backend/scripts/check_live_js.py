"""Checks that the website's live model gives the same numbers as live_win_model.py. Needs Node."""
import csv, json, subprocess
from pathlib import Path
import live_win_model as lw

ROOT = Path(__file__).resolve().parents[2]
JS = "import('./live.js').then(({ homeWin }) => { const o = []; for (let i = 1; i <= 12; i++) for (const t of [true, false]) for (let d = -12; d <= 12; d++) o.push(homeWin(i, t, d)); console.log(JSON.stringify(o)) })"
js = json.loads(subprocess.run(["node", "-e", JS], cwd=ROOT / "frontend/src", capture_output=True, text=True, check=True).stdout)
with lw.DATA.open(encoding="utf-8") as fh:
    away = [int(r["away_score"]) for r in csv.DictReader(fh)]
m = lw.LiveModel(away, lw.edge_for(away, 0.52))
py = [lw.stretch(m.home_win(i, t, d)) for i in range(1, 13) for t in (True, False) for d in range(-12, 13)]
worst = max(abs(a - b) for a, b in zip(js, py))
assert len(js) == len(py) and worst < 1e-6, worst
print(f"{len(py)} situations match, largest difference {worst:.1e}")
