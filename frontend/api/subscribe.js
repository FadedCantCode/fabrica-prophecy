import { createHash } from 'node:crypto'
import { put, del } from '@vercel/blob'

// Early-access list. One private file per address, named by its hash, so signing up
// twice does not create duplicates and an address can be removed with DELETE.
const json = (body, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } })
const fileFor = (email) => `signups/${createHash('sha256').update(email).digest('hex')}.json`

async function read(request) {
  const text = await request.text()
  if (text.length > 2000) return null
  try {
    const b = JSON.parse(text)
    const email = String(b.email ?? '').trim().toLowerCase()
    return email.length <= 200 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? { ...b, email } : null
  } catch { return null }
}

export async function POST(request) {
  const b = await read(request)
  if (!b) return json({ error: '請輸入正確的 Email。' }, 400)
  if (b.website) return json({ ok: true })
  if (b.consent !== true) return json({ error: '請先勾選同意，才能登記。' }, 400)
  try {
    await put(fileFor(b.email), JSON.stringify({ email: b.email, consentAt: new Date().toISOString() }), {
      access: 'private', contentType: 'application/json', addRandomSuffix: false, allowOverwrite: true,
    })
    return json({ ok: true })
  } catch (e) {
    console.error('signup failed:', e?.name, e?.message)
    return json({ error: '現在無法登記，請稍後再試一次。' }, 503)
  }
}

export async function DELETE(request) {
  const b = await read(request)
  if (!b) return json({ error: '請輸入正確的 Email。' }, 400)
  try { await del(fileFor(b.email)); return json({ ok: true }) } catch (e) {
    console.error('removal failed:', e?.name, e?.message)
    return json({ error: '現在無法刪除，請稍後再試一次。' }, 503)
  }
}
