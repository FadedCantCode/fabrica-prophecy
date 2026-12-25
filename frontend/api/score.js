import { createHash, timingSafeEqual } from 'node:crypto'
import { get, put, BlobPreconditionFailedError } from '@vercel/blob'
import { dangerouslyDeleteByTag } from '@vercel/functions'

// Today's scoreboard, typed in by the site owner at /?edit and read by every visitor.
// It is one private file. Preview deployments use their own file, never the live one.
const FILE = `scoreboard/${process.env.VERCEL_ENV || 'development'}.json`
const TAG = 'scoreboard'
const EMPTY = { rev: 0, games: [] }

// The free plan allows 2,000 saves a month, shared with the signup list. Going over blocks
// both for 30 days, so the scoreboard stops itself first.
const SAVES_PER_MONTH = 1500

const json = (body, status = 200, headers = { 'Cache-Control': 'no-store' }) => Response.json(body, { status, headers })
const digest = (s) => createHash('sha256').update(s).digest()
const whole = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi

async function load() {
  const r = await get(FILE, { access: 'private', useCache: false })
  return r ? { board: await new Response(r.stream).json(), etag: r.blob.etag } : { board: EMPTY }
}
// A game nobody touched keeps its old update time, so visitors can see that it is out of date.
const same = (old, g) => Object.keys(g).every((k) => old[k] === g[k])
const visible = ({ rev, games }) => ({ rev, games })

function clean(games) {
  if (!Array.isArray(games) || games.length > 3) return null
  const teams = games.flatMap((g) => [g?.away, g?.home])
  if (new Set(teams).size !== teams.length) return null
  const ok = games.every((g) => whole(g.away, 0, 5) && whole(g.home, 0, 5) && whole(g.as, 0, 99) && whole(g.hs, 0, 99)
    && whole(g.inning, 1, 12) && typeof g.top === 'boolean' && typeof g.final === 'boolean')
  return ok ? games.map(({ away, home, as, hs, inning, top, final }) => ({ away, home, as, hs, inning, top, final })) : null
}

export async function GET(request) {
  // A query string would get its own cache entry, and so its own read from storage.
  if (new URL(request.url).search) return json({ error: '網址不正確。' }, 400)
  try {
    const { board } = await load()
    return json(visible(board), 200, {
      'Cache-Control': 'no-store', 'Vercel-CDN-Cache-Control': 'public, max-age=900', 'Vercel-Cache-Tag': TAG,
    })
  } catch (e) {
    console.error('scoreboard read failed:', e?.name, e?.message)
    return json({ error: '現在無法讀取比分。' }, 503)
  }
}

export async function POST(request) {
  const key = process.env.SCOREBOARD_KEY ?? ''
  if (key.length < 12) return json({ error: '還沒設定比分板密碼，或密碼少於 12 個字。' }, 503)
  const text = await request.text()
  let b
  try { b = text.length <= 4000 ? JSON.parse(text) : null } catch { b = null }
  if (!timingSafeEqual(digest(String(b?.key ?? '')), digest(key))) return json({ error: '密碼不正確。' }, 401)
  const games = clean(b.games)
  if (!games) return json({ error: '比分資料不正確，請檢查球隊、局數和比分。' }, 400)

  try {
    const { board, etag } = await load()
    if (b.rev !== board.rev) return json({ error: '比分已在別的地方更新過。已載入最新比分，請再改一次。', board: visible(board) }, 409)
    const now = new Date().toISOString(), month = now.slice(0, 7)
    const saves = (board.month === month ? board.saves : 0) + 1
    if (saves > SAVES_PER_MONTH) return json({ error: '這個月的免費更新次數已用完，下個月才能再更新。' }, 429)
    const next = { rev: board.rev + 1, month, saves, games: games.map((g) => ({ ...g, at: board.games.find((o) => same(o, g))?.at ?? now })) }
    await put(FILE, JSON.stringify(next), {
      access: 'private', contentType: 'application/json', addRandomSuffix: false,
      ...(etag ? { allowOverwrite: true, ifMatch: etag } : { allowOverwrite: false }),
    })
    // The score is saved by now. If this fails, visitors still get it within 15 minutes.
    let delayed = false
    try { await dangerouslyDeleteByTag(TAG) } catch (e) { delayed = true; console.error('scoreboard purge failed:', e?.message) }
    return json({ ...visible(next), delayed })
  } catch (e) {
    if (e instanceof BlobPreconditionFailedError) return json({ error: '比分剛剛在別的地方更新過，請重新整理頁面。' }, 409)
    console.error('scoreboard save failed:', e?.name, e?.message)
    return json({ error: '現在無法儲存，請稍後再試一次。' }, 503)
  }
}
