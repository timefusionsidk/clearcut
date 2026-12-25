import { blank } from './compose'
import type { Stroke } from './types'

/** Dabs a soft round brush along a stroke, from point `from` onwards. */
export function paint(cutout: HTMLCanvasElement, original: HTMLCanvasElement, stroke: Stroke, from = 0) {
  const ctx = cutout.getContext('2d')
  if (!ctx) return
  const { width: W, height: H } = cutout
  const r = Math.max(2, stroke.radius * Math.max(W, H))
  const size = Math.ceil(r * 2)
  const dab = blank(size, size)

  const press = (x: number, y: number) => {
    dab.ctx.globalCompositeOperation = 'source-over'
    dab.ctx.clearRect(0, 0, size, size)
    if (stroke.tool === 'stick') {
      dab.ctx.drawImage(original, x - r, y - r, size, size, 0, 0, size, size)
      dab.ctx.globalCompositeOperation = 'destination-in'
    }
    const soft = dab.ctx.createRadialGradient(r, r, r * 0.72, r, r, r)
    soft.addColorStop(0, '#000')
    soft.addColorStop(1, 'transparent')
    dab.ctx.fillStyle = soft
    dab.ctx.fillRect(0, 0, size, size)
    ctx.globalCompositeOperation = stroke.tool === 'stick' ? 'source-over' : 'destination-out'
    ctx.drawImage(dab.canvas, x - r, y - r)
  }

  const points = stroke.points.map(([x, y]) => [x * W, y * H])
  if (!from && points[0]) press(points[0][0], points[0][1])
  for (let i = Math.max(1, from); i < points.length; i++) {
    const [ax, ay] = points[i - 1]
    const [bx, by] = points[i]
    const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / (r * 0.3)))
    for (let k = 1; k <= steps; k++) press(ax + ((bx - ax) * k) / steps, ay + ((by - ay) * k) / steps)
  }
  ctx.globalCompositeOperation = 'source-over'
}

/** Starts again from the model's cutout and replays what is left. */
export function replay(clean: HTMLCanvasElement, original: HTMLCanvasElement, strokes: Stroke[]) {
  const { canvas, ctx } = blank(clean.width, clean.height)
  ctx.drawImage(clean, 0, 0)
  for (const stroke of strokes) paint(canvas, original, stroke)
  return canvas
}
