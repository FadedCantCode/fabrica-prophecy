import raw from './results.js'

// Elo with K=6 and no home advantage. A game's probability only uses earlier days.
const CODES = 'WUFRCT'
const WARMUP = 20
export const teams = ['味全龍', '統一7-ELEVEn獅', '富邦悍將', '樂天桃猿', '中信兄弟', '台鋼雄鷹']
const elo = Array(6).fill(1500), played = Array(6).fill(0)

// [date, away, home, awayScore, homeScore, P(home wins), counts towards accuracy]
export const games = raw.split('\n').flatMap((line) => {
  const [d, ...list] = line.split(' ')
  const day = list.map((s) => {
    const [, a, as, hs, h] = s.match(/(\w)(\d+)-(\d+)(\w)/)
    const [i, j] = [CODES.indexOf(a), CODES.indexOf(h)]
    const p = 1 / (1 + 10 ** ((elo[i] - elo[j]) / 400))
    return [`2026-${d.slice(0, 2)}-${d.slice(2)}`, i, j, +as, +hs, p, Math.min(played[i], played[j]) >= WARMUP ? 1 : 0]
  })
  for (const [, i, j, as, hs, p] of day) {
    const step = 6 * ((as === hs ? 0.5 : hs > as ? 1 : 0) - p)
    elo[j] += step; elo[i] -= step
    if (as !== hs) { played[i]++; played[j]++ }
  }
  return day
})

export function downloadCsv() {
  const rows = [['date', 'away', 'home', 'away_score', 'home_score', 'home_win_probability'],
    ...games.map(([d, a, h, as, hs, p]) => [d, teams[a], teams[h], as, hs, p.toFixed(4)])]
  const url = URL.createObjectURL(new Blob(['\ufeff' + rows.map((r) => r.join(',')).join('\r\n')], { type: 'text/csv' }))
  Object.assign(document.createElement('a'), { href: url, download: 'cpbl_2026_games.csv' }).click()
  URL.revokeObjectURL(url)
}
