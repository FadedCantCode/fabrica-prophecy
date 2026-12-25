import { useMemo, useState } from 'react'
import season from './season.json'

const DAYS = [...new Set(season.games.map((g) => g[0]))]
const WEEK = '日一二三四五六'
const label = (d) => `${+d.slice(5, 7)} 月 ${+d.slice(8)} 日（${WEEK[new Date(d + 'T00:00:00Z').getUTCDay()]}）`
const short = (t) => t.replace('7-ELEVEn', '')
const tie = (g) => g[3] === g[4]
const right = (g) => g[5] > 0.5 === g[4] > g[3]
const counts = (g) => g[6] === 1 && !tie(g)
const START = DAYS.indexOf('2026-09-26')

function Game({ g, open, onOpen }) {
  const [, a, h, as, hs, p] = g
  const home = p > 0.5, conf = Math.max(p, 1 - p) * 100, pick = short(season.teams[home ? h : a])
  const verdict = tie(g) ? '和局' : right(g) ? '猜對' : '猜錯'
  return (
    <li className="game">
      <div className="teams">
        <span className={home ? '' : 'pick'}>{short(season.teams[a])}</span>
        <span className="score num" aria-live="polite">{open ? `${as} : ${hs}` : '對'}</span>
        <span className={home ? 'pick' : ''}>{short(season.teams[h])}</span>
      </div>
      <div className="bar" aria-hidden="true"><i style={{ width: `${(1 - p) * 100}%` }} className={home ? '' : 'on'} /><i style={{ width: `${p * 100}%` }} className={home ? 'on' : ''} /></div>
      <div className="foot">
        <p>{conf < 50.05 ? '五五波，沒有看好任何一隊' : <>賽前看好<b>{pick}</b>，機率 <b className="num">{conf.toFixed(1)}%</b></>}</p>
        {open
          ? <p className={`verdict ${tie(g) ? '' : right(g) ? 'yes' : 'no'}`}>{g[6] ? verdict : `${verdict}，不列入計算`}</p>
          : <button className="btn small" onClick={onOpen}>看結果</button>}
      </div>
    </li>
  )
}

export default function Replay() {
  const [i, setI] = useState(START)
  const [open, setOpen] = useState({})
  const day = DAYS[i]
  const games = season.games.filter((g) => g[0] === day)
  const before = useMemo(() => {
    const c = season.games.filter((g) => g[0] < day && counts(g))
    return [c.filter(right).length, c.length]
  }, [day])
  const shown = games.filter((g, k) => open[`${day}${k}`])
  const ok = before[0] + shown.filter((g) => counts(g) && right(g)).length
  const all = before[1] + shown.filter(counts).length
  const go = (n) => setI(Math.max(0, Math.min(DAYS.length - 1, n)))
  const allOpen = shown.length === games.length

  return (
    <div className="player">
      <div className="player-top">
        <button className="btn square" onClick={() => go(i - 1)} disabled={i === 0} aria-label="前一個比賽日">◀</button>
        <h3>{label(day)}</h3>
        <button className="btn square" onClick={() => go(i + 1)} disabled={i === DAYS.length - 1} aria-label="下一個比賽日">▶</button>
      </div>
      <input type="range" min="0" max={DAYS.length - 1} value={i} onChange={(e) => go(+e.target.value)} aria-label="選擇比賽日" aria-valuetext={label(day)} />
      <div className="ends"><span>3 月 28 日開幕</span><span>10 月 6 日收官</span></div>
      <ul>{games.map((g, k) => <Game key={day + k} g={g} open={!!open[`${day}${k}`]} onOpen={() => setOpen({ ...open, [`${day}${k}`]: true })} />)}</ul>
      <div className="tally">
        <p>{all ? <>截至這裡，猜對 <b className="num">{ok}</b> 場，共 <b className="num">{all}</b> 場，準確率 <b className="num">{((ok / all) * 100).toFixed(1)}%</b></> : '開季初期資料太少。兩隊都打滿 20 場後才開始計算準確率。'}</p>
        {allOpen
          ? <button className="btn" onClick={() => go(i + 1)} disabled={i === DAYS.length - 1}>下一個比賽日</button>
          : <button className="btn" onClick={() => setOpen({ ...open, ...Object.fromEntries(games.map((_, k) => [`${day}${k}`, true])) })}>看當天全部結果</button>}
      </div>
    </div>
  )
}
