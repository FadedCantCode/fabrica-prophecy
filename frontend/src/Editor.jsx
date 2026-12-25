import { useEffect, useState } from 'react'
import { Side, Inning, Odds } from './Live.jsx'
import { isOver } from './live.js'

const FRESH = { as: 0, hs: 0, inning: 1, top: true, final: false }

export default function Editor() {
  const [board, setBoard] = useState(null)          // null until loaded
  const [msg, setMsg] = useState(['', ''])
  const [busy, setBusy] = useState(false)
  const games = board?.games ?? []
  const setGames = (list) => { setBoard({ ...board, games: list }); setMsg(['', '']) }
  const change = (i, patch) => setGames(games.map((g, j) => (j === i ? { ...g, ...patch } : g)))

  async function load() {
    setMsg(['', ''])
    try {
      const r = await fetch('/api/score')
      if (!r.ok) throw new Error()
      setBoard(await r.json())
    } catch { setMsg(['error', '現在無法載入比分，請稍後再試一次。']) }
  }
  useEffect(() => { load() }, [])

  function add() {
    const used = games.flatMap((g) => [g.away, g.home])
    const [away, home] = [0, 1, 2, 3, 4, 5].filter((t) => !used.includes(t))
    setGames([...games, { ...FRESH, away, home }])
  }

  async function save(e) {
    e.preventDefault()
    const teams = games.flatMap((g) => [g.away, g.home])
    if (new Set(teams).size !== teams.length) return setMsg(['error', '同一支球隊不能同時出現在兩場比賽。'])
    if (games.some((g) => !g.final && isOver(g.inning, g.top, g.hs - g.as))) return setMsg(['error', '有一場照比分已經結束，請勾選「比賽結束」，或檢查局數和比分。'])
    const key = new FormData(e.target).get('key')
    setBusy(true); setMsg(['', ''])
    try {
      const r = await fetch('/api/score', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key, rev: board.rev, games }) })
      const j = await r.json().catch(() => ({}))
      const latest = r.ok ? j : j.board
      if (latest) setBoard({ rev: latest.rev, games: latest.games })
      if (!r.ok) throw new Error(j.error || '現在無法儲存，請稍後再試一次。')
      setMsg(['done', j.delayed ? '已儲存。訪客最晚 15 分鐘後會看到。' : '已更新。訪客大約 30 秒內會看到。'])
    } catch (err) {
      setMsg(['error', err instanceof TypeError ? '連線失敗，請檢查網路後再試一次。' : err.message])
    } finally { setBusy(false) }
  }

  return (
    <main className="wrap editor">
      <h1 className="logo">比分輸入</h1>
      <p className="lead">每半局結束後，填入比分和接下來的半局，再按「更新比分」。所有訪客都會看到。</p>
      {board && !games.length && <p className="lead">目前沒有比賽，訪客不會看到比分板。</p>}
      {games.map((g, i) => (
        <div className="player live" key={i}>
          <div className="sides">
            <Side role="客隊" team={g.away} other={g.home} score={g.as} onTeam={(away) => change(i, { away })} onScore={(as) => change(i, { as })} />
            <Side role="主隊" team={g.home} other={g.away} score={g.hs} onTeam={(home) => change(i, { home })} onScore={(hs) => change(i, { hs })} />
          </div>
          {!g.final && <Inning inning={g.inning} top={g.top} onInning={(inning) => change(i, { inning })} onTop={(top) => change(i, { top })} />}
          {!g.final && <Odds {...g} lead={g.hs - g.as} />}
          <label className="check"><input type="checkbox" checked={g.final} onChange={(e) => change(i, { final: e.target.checked })} /><span>比賽結束</span></label>
          <button type="button" className="link remove" onClick={() => setGames(games.filter((_, j) => j !== i))}>移除這場</button>
        </div>
      ))}
      {board && games.length < 3 && <button type="button" className="btn white" onClick={add}>新增一場比賽</button>}
      {board
        ? <form onSubmit={save}>
            <input type="text" name="username" autoComplete="username" value="scoreboard" readOnly className="trap" tabIndex="-1" aria-hidden="true" />
            <label htmlFor="key">比分板密碼</label>
            <input id="key" name="key" type="password" required autoComplete="current-password" />
            <div className="actions" style={{ marginTop: 16 }}>
              <button className="btn" disabled={busy}>{busy ? '儲存中' : '更新比分'}</button>
              <a className="link" href="/#live">看訪客畫面</a>
            </div>
          </form>
        : msg[0] === 'error' && <button type="button" className="btn" onClick={load}>重新載入</button>}
      <p role="status" className={`msg ${msg[0]}`}>{msg[1]}</p>
    </main>
  )
}
