import { useEffect, useState } from 'react'
import { teams } from './season.js'
import { short, Odds } from './Live.jsx'

const HOUR = 3600e3
const clock = (at) => new Date(at).toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Taipei' })

function Game({ g }) {
  const lead = g.hs - g.as
  const late = !g.final && Date.now() - Date.parse(g.at) > HOUR / 2
  return (
    <div className="player">
      <div className="teams">
        <span className={lead < 0 ? 'pick' : ''}>{short(teams[g.away])}</span>
        <b className="num score">{g.as} : {g.hs}</b>
        <span className={lead > 0 ? 'pick' : ''}>{short(teams[g.home])}</span>
      </div>
      <p className="when">{g.final ? '比賽結束' : `${g.inning} 局${g.top ? '上' : '下'}開始前`}，{clock(g.at)} 更新{late && '。已超過 30 分鐘沒更新，實際比分可能不同'}</p>
      {g.final
        ? <div className="result"><p><b>{lead ? `${short(teams[lead > 0 ? g.home : g.away])}獲勝` : '雙方和局'}</b></p></div>
        : <Odds {...g} lead={lead} />}
    </div>
  )
}

export default function Board() {
  const [games, setGames] = useState([])
  useEffect(() => {
    let timer, stopped = false
    async function refresh() {
      clearTimeout(timer)
      let wait = 5 * 60e3
      try {
        const r = await fetch('/api/score')
        if (r.ok) {
          const recent = (await r.json()).games.filter((g) => Date.now() - Date.parse(g.at) < 15 * HOUR)
          if (stopped) return
          setGames(recent)
          if (recent.some((g) => !g.final)) wait = 30e3
        }
      } catch { /* offline: keep what is shown and try again */ }
      if (!stopped && !document.hidden) { clearTimeout(timer); timer = setTimeout(refresh, wait) }
    }
    const onShow = () => (document.hidden ? clearTimeout(timer) : refresh())
    refresh()
    document.addEventListener('visibilitychange', onShow)
    return () => { stopped = true; clearTimeout(timer); document.removeEventListener('visibilitychange', onShow) }
  }, [])

  if (!games.length) return null
  return (
    <div className="board">
      <h3>現在的比賽</h3>
      {games.map((g) => <Game key={`${g.away}-${g.home}`} g={g} />)}
      <p>比分由本站人工輸入，大約每半局更新一次，不是官方即時比分。</p>
    </div>
  )
}
