import { useState } from 'react'
import Orb from './Orb.jsx'
import Replay from './Replay.jsx'
import Live from './Live.jsx'
import Board from './Board.jsx'
import { downloadCsv } from './season.js'

// From backend/data/season_backtest_output.txt and backend/scripts/model_v2.py.
// name, correct out of 296, 95% range
const MODELS = [
  ['Elo（網站採用）', 156, 47.0, 58.3],
  ['Log5 球隊勝率', 153, 46.0, 57.3],
  ['選戰績較好的隊', 152, 45.7, 57.0],
  ['多特徵邏輯迴歸', 148, 44.3, 55.7],
  ['一律選主隊', 146, 43.7, 55.0],
]
const x = (v) => `${((v - 40) / 25) * 100}%`

function Report() {
  return (
    <section id="report" className="report">
      <div className="wrap">
        <h2>目前沒有模型明顯贏過擲硬幣。</h2>
        <p className="lead">我們拿 2026 年的 296 場比賽，測試五種預測方法。每次預測只能看到當天以前的賽果。最好的 Elo 猜對 156 場，也就是 52.7%。</p>
        <div className="chart" role="table" aria-label="五種方法的準確率與 95% 誤差範圍">
          {MODELS.map(([n, k, lo, hi]) => (
            <div className="row" role="row" key={n}>
              <span role="cell" className="name">{n}</span>
              <span role="cell" className="track">
                <i className="half" /><i className="range" style={{ left: x(lo), width: `${((hi - lo) / 25) * 100}%` }} /><i className="dot" style={{ left: x((k / 296) * 100) }} />
                <span className="sr">95% 範圍 {lo}% 到 {hi}%</span>
              </span>
              <span role="cell" className="num pct">{((k / 296) * 100).toFixed(1)}%</span>
            </div>
          ))}
          <div className="row axis" aria-hidden="true"><span /><span className="track"><em style={{ left: x(50) }}>50% 擲硬幣</em></span><span /></div>
        </div>
        <p className="note">圓點是實際準確率，橫條是誤差範圍。五條都跨過 50%，所以我們還不能說任何一個方法有效。在能證明之前，我們不賣預測。</p>
      </div>
    </section>
  )
}

function Signup() {
  const [state, setState] = useState('idle')
  const [msg, setMsg] = useState('')
  async function send(e) {
    e.preventDefault()
    const remove = e.nativeEvent.submitter?.value === 'remove'
    const f = new FormData(e.target)
    setState('busy'); setMsg('')
    try {
      const r = await fetch('/api/subscribe', {
        method: remove ? 'DELETE' : 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: f.get('email'), consent: f.get('consent') === 'on', website: f.get('website') }),
      })
      const j = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(j.error || '現在無法登記，請稍後再試一次。')
      setMsg(remove ? '已刪除這個 Email 的登記資料。' : '登記完成。2027 球季開始前，我們會寄信通知你。')
      setState('done')
      if (!remove) e.target.reset()
    } catch (err) {
      setMsg(err instanceof TypeError ? '連線失敗，請檢查網路後再試一次。' : err.message); setState('error')
    }
  }
  return (
    <form onSubmit={send}>
      <label htmlFor="email">Email</label>
      <input id="email" name="email" type="email" required maxLength="200" autoComplete="email" placeholder="you@example.com" />
      <input name="website" tabIndex="-1" autoComplete="off" className="trap" aria-hidden="true" />
      <label className="check"><input type="checkbox" name="consent" /><span>我已滿 18 歲，並同意 Fabrica Prophecy 保存我的 Email，只用來通知開放訂閱。</span></label>
      <div className="actions">
        <button className="btn blue" disabled={state === 'busy'}>{state === 'busy' ? '登記中' : '預約開通通知'}</button>
        <button className="link" value="remove" disabled={state === 'busy'}>刪除我的登記</button>
      </div>
      <p role="status" className={`msg ${state}`}>{msg}</p>
    </form>
  )
}

export default function App() {
  return (
    <>
      <header>
        <a href="#top" className="logo">Fabrica Prophecy</a>
        <nav aria-label="主選單"><a href="#replay">重播球季</a><a href="#live">場中勝率</a><a href="#report">成績單</a><a href="#subscribe">訂閱</a></nav>
      </header>
      <main id="top">
        <section className="hero">
          <div className="wrap">
            <h1>每家都說<br />自己很準<br />我們公開<br />成績單</h1>
            <div className="hero-side">
              <Orb />
              <p>中職 2026 全季 360 場，每場的賽前機率、最後比數、猜對猜錯，都在這裡。</p>
              <div className="actions"><a className="btn" href="#replay">重播 2026 球季</a><a className="btn white" href="#subscribe">預約 2027 訂閱</a></div>
            </div>
          </div>
        </section>
        <section id="replay" className="replay">
          <div className="wrap">
            <h2>回到比賽那天，先看預測，再看結果。</h2>
            <p className="lead">真實賽果，沒有挑過。拖動日期，任何一天都能查。</p>
            <Replay />
          </div>
        </section>
        <section id="live" className="live-section">
          <div className="wrap">
            <h2>比賽打到一半，現在誰的勝算大？</h2>
            <p className="lead">邊看球邊輸入局數和比分，馬上算出勝率。比分由你輸入，本站沒有連接即時比分。</p>
            <Board />
            <Live />
            <p className="note">用同一套方法回測 2026 年分出勝負的比賽：打完 6 局後猜對 78.9%，7 局後 84.8%，8 局後 90.7%。準確率高，主要是因為已經知道比分。模型不考慮球隊強弱、投手、出局數和壘上跑者，也沒有證明能贏過賠率。</p>
          </div>
        </section>
        <Report />
        <section id="subscribe" className="subscribe">
          <div className="wrap">
            <h2>現在免費。證明有用，再收費。</h2>
            <div className="plans">
              <article>
                <h3>免費版</h3>
                <p className="price num">NT$0</p>
                <ul><li>2026 全季重播</li><li>完整準確率成績單</li><li><button className="link flush" onClick={downloadCsv}>下載 360 場賽果與機率（CSV）</button></li></ul>
                <a className="btn" href="#replay">開始重播</a>
              </article>
              <article className="pro">
                <h3>Pro，2027 球季規劃中</h3>
                <p className="price">價格未定</p>
                <ul><li>每日對戰整理：戰績、近況、休息天數</li><li>先發投手納入模型</li><li>開賽前公開預測，並附上時間戳記</li></ul>
                <p>固定月費，不按輸贏計費，也不抽成。現在登記不會扣款。</p>
                <Signup />
              </article>
            </div>
          </div>
        </section>
        <section className="faq">
          <div className="wrap">
            <h2>你可能想問</h2>
            <details><summary>可以照著預測下注嗎？</summary><p>不建議。目前的準確率和擲硬幣沒有明顯差別，照著下注，長期很可能會輸。</p></details>
            <details><summary>重播裡的機率是事後調整的嗎？</summary><p>這是球季結束後重新計算的回測，不是當時公開的預測。每場只使用當天以前的賽果，參數在看到結果前就固定。2027 球季起，我們計畫在開賽前公開預測。</p></details>
            <details><summary>資料從哪裡來？</summary><p>賽果整理自公開的比分網站，並和六隊的全年勝敗、得失分核對過，全部吻合。</p></details>
          </div>
        </section>
      </main>
      <footer>
        <div className="wrap">
          <p className="logo">Fabrica Prophecy</p>
          <p>本站是賽事資訊分析工具，不提供下注或代操，內容不構成投注建議，也不保證任何結果。未滿 18 歲不得購買或兌領運動彩券。本站與中華職棒大聯盟、台灣運彩及各球團均無關聯。</p>
        </div>
      </footer>
    </>
  )
}
