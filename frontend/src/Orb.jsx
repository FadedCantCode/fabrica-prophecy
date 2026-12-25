import { useEffect, useRef } from 'react'

// A baseball as a crystal ball, drawn in 1-bit: every pixel is black, white or blue,
// and all shading comes from an ordered dither.
const N = 168
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16)
const SEAM = Array.from({ length: 220 }, (_, i) => {
  const t = (i / 220) * Math.PI * 2
  return [0.75 * Math.cos(t) + 0.25 * Math.cos(3 * t), 0.75 * Math.sin(t) - 0.25 * Math.sin(3 * t), 0.866 * Math.sin(2 * t)]
})
const LIGHT = [-0.48, -0.6, 0.64]

function draw(ctx, img, ay, ax) {
  const [cy, sy, cx, sx] = [Math.cos(ay), Math.sin(ay), Math.cos(ax), Math.sin(ax)]
  const seam = SEAM.map(([x, y, z], i) => {
    const x1 = x * cy + z * sy, z1 = z * cy - x * sy
    return [x1, y * cx - z1 * sx, y * sx + z1 * cx, i]
  }).filter((p) => p[2] > -0.15)
  const d = img.data, r = N / 2 - 2
  d.fill(0)
  for (let py = 0; py < N; py++) for (let px = 0; px < N; px++) {
    const x = (px - N / 2 + 0.5) / r, y = (py - N / 2 + 0.5) / r, q = x * x + y * y
    if (q > 1) continue
    const z = Math.sqrt(1 - q)
    let best = 0, id = 0
    for (const p of seam) { const v = x * p[0] + y * p[1] + z * p[2]; if (v > best) { best = v; id = p[3] } }
    const lit = x * LIGHT[0] + y * LIGHT[1] + z * LIGHT[2]
    const tone = Math.min(1, Math.max(0, 0.36 + lit * 0.8))
    const o = (py * N + px) * 4
    const stitch = best > 0.9993 || (best > 0.9925 && id % 5 < 2)
    if (stitch) { d[o] = 0; d[o + 1] = 25; d[o + 2] = 255 }
    else { const c = q > 0.975 || tone < BAYER[(py % 4) * 4 + (px % 4)] ? 0 : 255; d[o] = d[o + 1] = d[o + 2] = c }
    d[o + 3] = 255
  }
  ctx.putImageData(img, 0, 0)
}

export default function Orb() {
  const ref = useRef(null)
  useEffect(() => {
    const c = ref.current, ctx = c.getContext('2d'), img = ctx.createImageData(N, N)
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    let ay = 0.5, ax = 0.35, v = still ? 0 : 0.035, drag = null, seen = true, raf, last = 0
    const loop = (t) => {
      raf = requestAnimationFrame(loop)
      if (!seen || t - last < 60) return
      last = t
      if (!drag) { ay += v; v += ((still ? 0 : 0.035) - v) * 0.04 }
      draw(ctx, img, ay, ax)
    }
    const down = (e) => { drag = [e.clientX, e.clientY]; c.setPointerCapture(e.pointerId) }
    const move = (e) => {
      if (!drag) return
      v = (e.clientX - drag[0]) * 0.012; ay += v
      ax = Math.max(-1, Math.min(1, ax + (e.clientY - drag[1]) * 0.006)); drag = [e.clientX, e.clientY]
    }
    const up = () => { drag = null }
    const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting })
    io.observe(c)
    c.addEventListener('pointerdown', down); c.addEventListener('pointermove', move)
    c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up)
    raf = requestAnimationFrame(loop)
    return () => { cancelAnimationFrame(raf); io.disconnect() }
  }, [])
  return <canvas ref={ref} width={N} height={N} className="orb" role="img" aria-label="旋轉的棒球，可以左右拖曳轉動" />
}
