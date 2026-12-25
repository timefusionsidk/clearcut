import { blank } from './compose'
import type { Box, Point } from './types'

const GRID = 220
const POINTS = 480

/**
 * Finds the line the scissors follow: the edge of the largest solid shape in
 * the cutout, slightly outside it. Returns null when there is nothing to cut.
 */
export function traceOutline(cutout: HTMLCanvasElement): { outline: Point[]; box: Box } | null {
  const scale = GRID / Math.max(cutout.width, cutout.height)
  const { canvas, ctx } = blank(cutout.width * scale, cutout.height * scale)
  ctx.drawImage(cutout, 0, 0, canvas.width, canvas.height)
  const { width: w, height: h } = canvas
  const { data } = ctx.getImageData(0, 0, w, h)

  let solid: Uint8Array = new Uint8Array(w * h)
  for (let i = 0; i < solid.length; i++) solid[i] = data[i * 4 + 3] > 110 ? 1 : 0
  solid = grow(grow(solid, w, h), w, h)

  const shape = largest(solid, w, h)
  if (!shape || shape.cells.length < w * h * 0.004) return null

  const inside = new Uint8Array(w * h)
  let first = shape.cells[0]
  let [x0, y0, x1, y1] = [w, h, 0, 0]
  for (const cell of shape.cells) {
    inside[cell] = 1
    first = Math.min(first, cell)
    const x = cell % w
    const y = (cell - x) / w
    x0 = Math.min(x0, x)
    y0 = Math.min(y0, y)
    x1 = Math.max(x1, x + 1)
    y1 = Math.max(y1, y + 1)
  }
  const loop = smooth(smooth(walk(inside, w, h, first)))
  const line = even([...loop, loop[0]]).slice(0, -1)
  // Start low on the left, where the handles have room.
  let start = 0
  let best = Infinity
  line.forEach(([x, y], i) => {
    const d = x ** 2 + (y - h * 0.72) ** 2
    if (d < best) [best, start] = [d, i]
  })
  const outline = [...line.slice(start), ...line.slice(0, start)].map(([x, y]): Point => [x / w, y / h])
  outline.push(outline[0])
  return { outline, box: { x: x0 / w, y: y0 / h, w: (x1 - x0) / w, h: (y1 - y0) / h } }
}

function grow(from: Uint8Array, w: number, h: number) {
  const to = from.slice()
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (!from[y * w + x]) continue
      if (x) to[y * w + x - 1] = 1
      if (x < w - 1) to[y * w + x + 1] = 1
      if (y) to[(y - 1) * w + x] = 1
      if (y < h - 1) to[(y + 1) * w + x] = 1
    }
  return to
}

function largest(solid: Uint8Array, w: number, h: number) {
  const seen = new Uint8Array(w * h)
  let best: number[] | null = null
  for (let i = 0; i < solid.length; i++) {
    if (!solid[i] || seen[i]) continue
    const cells = [i]
    seen[i] = 1
    for (let k = 0; k < cells.length; k++) {
      const cell = cells[k]
      const x = cell % w
      for (const [next, ok] of [
        [cell - 1, x > 0],
        [cell + 1, x < w - 1],
        [cell - w, cell >= w],
        [cell + w, cell < w * (h - 1)],
      ] as const)
        if (ok && solid[next] && !seen[next]) {
          seen[next] = 1
          cells.push(next)
        }
    }
    if (!best || cells.length > best.length) best = cells
  }
  return best && { cells: best }
}

/** Walks clockwise along the cell edges, keeping the shape on the right. */
function walk(inside: Uint8Array, w: number, h: number, first: number): Point[] {
  const at = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && inside[y * w + x] === 1
  const steps: Point[] = [[1, 0], [0, 1], [-1, 0], [0, -1]]
  // The cells ahead on the left and right of each direction, from a corner.
  const left: Point[] = [[0, -1], [0, 0], [-1, 0], [-1, -1]]
  const right: Point[] = [[0, 0], [-1, 0], [-1, -1], [0, -1]]
  const x0 = first % w
  const y0 = (first - x0) / w
  let [x, y, d] = [x0, y0, 0]
  const line: Point[] = []
  do {
    line.push([x, y])
    x += steps[d][0]
    y += steps[d][1]
    if (at(x + left[d][0], y + left[d][1])) d = (d + 3) % 4
    else if (!at(x + right[d][0], y + right[d][1])) d = (d + 1) % 4
  } while ((x !== x0 || y !== y0 || d !== 0) && line.length < w * h * 4)
  return line
}

function smooth(line: Point[]): Point[] {
  const n = line.length
  return line.map((_, i) => {
    let [x, y] = [0, 0]
    for (let k = -3; k <= 3; k++) {
      const p = line[(i + k + n) % n]
      x += p[0]
      y += p[1]
    }
    return [x / 7, y / 7]
  })
}

/** The same line with `count` + 1 evenly spaced points, so the scissors keep a steady pace. */
export function even(line: Point[], count = POINTS): Point[] {
  const along = [0]
  for (let i = 1; i < line.length; i++)
    along.push(along[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]))
  const total = along[along.length - 1]
  const out: Point[] = []
  for (let i = 0, k = 0; i <= count; i++) {
    const want = (i / count) * total
    while (k < line.length - 2 && along[k + 1] < want) k++
    const f = (want - along[k]) / (along[k + 1] - along[k] || 1)
    out.push([line[k][0] + (line[k + 1][0] - line[k][0]) * f, line[k][1] + (line[k + 1][1] - line[k][1]) * f])
  }
  return out
}
