import { games } from './season.js'

// Same model as backend/scripts/live_win_model.py; backend/scripts/check_live_js.py compares the two.
const MAX_RUNS = 15, LAST_INNING = 12, SLOPE = 1.105, PREGAME = 0.52

const away = games.map((g) => g[3])
const mean = away.reduce((a, b) => a + b) / away.length
const p = mean / (away.reduce((s, v) => s + (v - mean) ** 2, 0) / (away.length - 1))
const r = (mean * p) / (1 - p) / 9

function runs(scale) {                       // chance of 0, 1, 2... runs in one half-inning
  const q = r / (r + ((r * (1 - p)) / p) * scale), d = [q ** r]
  for (let k = 1; k < MAX_RUNS; k++) d.push(d[k - 1] * ((k - 1 + r) / k) * (1 - q))
  const sum = d.reduce((a, b) => a + b)
  return d.map((v) => v / sum)
}

function model(edge) {
  const A = runs(1), H = runs(edge), memo = new Map()
  return function win(inning, top, lead) {
    if (top && inning > LAST_INNING) return 0.5
    if (top && inning > 9 && lead) return lead > 0 ? 1 : 0
    if (!top && inning >= 9 && lead > 0) return 1
    const key = `${inning}${top}${lead}`
    if (!memo.has(key)) memo.set(key, top
      ? A.reduce((s, q, k) => s + q * win(inning, false, lead - k), 0)
      : H.reduce((s, q, k) => s + q * win(inning + 1, true, lead + k), 0))
    return memo.get(key)
  }
}

const stretch = (v) => (v === 0 || v === 1 ? v : 1 / (1 + Math.exp(-SLOPE * Math.log(v / (1 - v)))))

let lo = 0.5, hi = 2
for (let i = 0; i < 25; i++) {
  const mid = (lo + hi) / 2
  if (stretch(model(mid)(1, true, 0)) < PREGAME) lo = mid; else hi = mid
}
const win = model((lo + hi) / 2)

/** Chance the home team wins, at the start of this half-inning. lead = home minus away. */
export const homeWin = (inning, top, lead) => stretch(win(inning, top, lead))

/** True when this score means the game has already ended. */
export const isOver = (inning, top, lead) => (top && inning > 9 && lead !== 0) || (!top && inning >= 9 && lead > 0)
