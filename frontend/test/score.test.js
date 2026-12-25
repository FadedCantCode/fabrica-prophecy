import { test, mock, beforeEach } from 'node:test'
import assert from 'node:assert/strict'

let file, purged, purgeFails
class BlobPreconditionFailedError extends Error {}
mock.module('@vercel/blob', { namedExports: {
  BlobPreconditionFailedError,
  get: async (path) => file ? { stream: new Response(file.text).body, blob: { etag: file.etag } } : null,
  put: async (path, text, o) => {
    if (file ? o.ifMatch !== file.etag : o.ifMatch) throw new BlobPreconditionFailedError()
    file = { text, etag: `e${Math.random()}`, path }
  },
} })
mock.module('@vercel/functions', { namedExports: { dangerouslyDeleteByTag: async (t) => { if (purgeFails) throw new Error('x'); purged.push(t) } } })
const { GET, POST } = await import('../api/score.js')

const KEY = 'correct horse battery'
const game = { away: 0, home: 1, as: 2, hs: 4, inning: 7, top: true, final: false }
const post = (body) => POST(new Request('https://x.test/api/score', { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body) }))
const read = (q = '') => GET(new Request(`https://x.test/api/score${q}`))
beforeEach(() => { file = null; purged = []; purgeFails = false; process.env.SCOREBOARD_KEY = KEY })

test('an empty board reads as no games', async () => {
  assert.deepEqual(await (await read()).json(), { rev: 0, games: [] })
})

test('a saved score is what visitors read, without internal counters', async () => {
  const r = await post({ key: KEY, rev: 0, games: [game] })
  assert.equal(r.status, 200)
  assert.deepEqual(purged, ['scoreboard'])
  const b = await (await read()).json()
  assert.deepEqual(Object.keys(b), ['rev', 'games'])
  const { at, ...rest } = b.games[0]
  assert.deepEqual(rest, game)
  assert.ok(Date.now() - Date.parse(at) < 5000)
})

test('nothing is saved without the right password', async () => {
  for (const key of ['wrong', '', undefined, null, KEY + ' ']) assert.equal((await post({ key, rev: 0, games: [game] })).status, 401)
  assert.equal((await post('not json')).status, 401)
  assert.equal(file, null)
})

test('a missing or short password setting locks saving', async () => {
  for (const k of [undefined, '', 'short']) {
    if (k === undefined) delete process.env.SCOREBOARD_KEY; else process.env.SCOREBOARD_KEY = k
    assert.equal((await post({ key: k ?? '', rev: 0, games: [game] })).status, 503)
  }
  assert.equal(file, null)
})

test('bad games are refused', async () => {
  const bad = [null, 'x', [null], [{ ...game, home: 0 }], [{ ...game, away: 6 }], [{ ...game, as: -1 }], [{ ...game, hs: 1.5 }],
    [{ ...game, inning: 13 }], [{ ...game, top: 'yes' }], [game, game], [{ ...game, final: undefined }]]
  for (const games of bad) assert.equal((await post({ key: KEY, rev: 0, games })).status, 400, JSON.stringify(games))
  assert.equal(file, null)
})

test('extra fields are not stored', async () => {
  await post({ key: KEY, rev: 0, games: [{ ...game, note: '<b>' }] })
  assert.ok(!file.text.includes('note'))
})

test('an out-of-date page cannot overwrite a newer score', async () => {
  await post({ key: KEY, rev: 0, games: [game] })
  const r = await post({ key: KEY, rev: 0, games: [{ ...game, hs: 9 }] })
  assert.equal(r.status, 409)
  assert.equal((await r.json()).board.games[0].hs, 4)
})

test('only the game that changed gets a new update time', async () => {
  const other = { ...game, away: 2, home: 3 }, old = '2020-01-01T00:00:00.000Z'
  file = { etag: 'a', text: JSON.stringify({ rev: 1, games: [{ ...game, at: old }, { ...other, at: old }] }) }
  const { games } = await (await post({ key: KEY, rev: 1, games: [{ ...game, inning: 8 }, other] })).json()
  assert.notEqual(games[0].at, old)
  assert.equal(games[1].at, old)
})

test('the board can be cleared', async () => {
  await post({ key: KEY, rev: 0, games: [game] })
  assert.equal((await post({ key: KEY, rev: 1, games: [] })).status, 200)
  assert.deepEqual((await (await read()).json()).games, [])
})

test('saving stops before the monthly free limit, and resets next month', async () => {
  const month = new Date().toISOString().slice(0, 7)
  file = { etag: 'a', text: JSON.stringify({ rev: 5, month, saves: 1500, games: [] }) }
  assert.equal((await post({ key: KEY, rev: 5, games: [game] })).status, 429)
  file = { etag: 'a', text: JSON.stringify({ rev: 5, month: '2020-01', saves: 1500, games: [] }) }
  assert.equal((await post({ key: KEY, rev: 5, games: [game] })).status, 200)
  assert.equal(JSON.parse(file.text).saves, 1)
})

test('a failed cache purge still reports the save, as delayed', async () => {
  purgeFails = true
  const r = await post({ key: KEY, rev: 0, games: [game] })
  assert.equal(r.status, 200)
  assert.equal((await r.json()).delayed, true)
})

test('query strings are refused, so they cannot force extra storage reads', async () => {
  assert.equal((await read('?x=1')).status, 400)
})
