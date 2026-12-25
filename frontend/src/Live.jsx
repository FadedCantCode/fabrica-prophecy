import { useState } from 'react'
import { teams as TEAMS } from './season.js'
import { homeWin } from './live.js'

const short = (t) => t.replace('7-ELEVEn', '')

function Side({ role, team, other, score, onTeam, onScore }) {
  return (
    <div className="side">
      <label>{role}
        <select value={team} onChange={(e) => onTeam(+e.target.value)}>
          {TEAMS.map((t, i) => <option key={t} value={i} disabled={i === other}>{short(t)}</option>)}
        </select>
      </label>
      <div className="stepper">
        <button className="btn square" onClick={() => onScore(score - 1)} disabled={score === 0} aria-label={`${role}減一分`}>−</button>
        <output className="num" aria-label={`${role}得分`}>{score}</output>
        <button className="btn square" onClick={() => onScore(score + 1)} disabled={score === 30} aria-label={`${role}加一分`}>＋</button>
      </div>
    </div>
  )
}

export default function Live() {
  const [away, setAway] = useState(0)
  const [home, setHome] = useState(1)
  const [as, setAs] = useState(2)
  const [hs, setHs] = useState(4)
  const [inning, setInning] = useState(7)
  const [top, setTop] = useState(true)
  const lead = hs - as
  const over = (top && inning > 9 && lead !== 0) || (!top && inning >= 9 && lead > 0)
  const p = homeWin(inning, top, lead), ahead = p >= 0.5
  const pct = Math.max(p, 1 - p) * 100

  return (
    <div className="player live">
      <div className="sides">
        <Side role="客隊" team={away} other={home} score={as} onTeam={setAway} onScore={setAs} />
        <Side role="主隊" team={home} other={away} score={hs} onTeam={setHome} onScore={setHs} />
      </div>
      <div className="inning">
        <label>局數
          <select value={inning} onChange={(e) => setInning(+e.target.value)}>
            {Array.from({ length: 12 }, (_, i) => <option key={i} value={i + 1}>第 {i + 1} 局</option>)}
          </select>
        </label>
        <label>即將開始
          <select value={top ? 'top' : 'bottom'} onChange={(e) => setTop(e.target.value === 'top')}>
            <option value="top">上半局</option><option value="bottom">下半局</option>
          </select>
        </label>
      </div>
      <div className="result">
        <div className="bar" aria-hidden="true"><i style={{ width: `${(1 - p) * 100}%` }} className={ahead ? '' : 'on'} /><i style={{ width: `${p * 100}%` }} className={ahead ? 'on' : ''} /></div>
        <p role="status">{over
          ? '照這個比分，比賽已經結束。請檢查局數和比分。'
          : <><b>{short(TEAMS[ahead ? home : away])}</b>獲勝機率 <b className="num">{pct > 99 ? '超過 99' : pct.toFixed(0)}%</b></>}</p>
      </div>
    </div>
  )
}
