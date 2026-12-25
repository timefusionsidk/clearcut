import { gradientById } from './gradients'
import type { Adjustments, EditorSettings, Pic } from './types'

/** Longest edge of the "Smaller" download. */
export const SMALL_MAX = 1400
/** Longest edge of the picture on the mat. */
export const PREVIEW_MAX = 1100
/** Phones refuse canvases much larger than this. */
const EDGE_MAX = 4096
const AREA_MAX = 16_000_000

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('Could not read that image.'))
    img.src = src
  })
}

const sizeOf = (pic: Pic) =>
  pic instanceof HTMLImageElement ? [pic.naturalWidth, pic.naturalHeight] : [pic.width, pic.height]

export function blank(width: number, height: number) {
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(width))
  canvas.height = Math.max(1, Math.round(height))
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas is not available in this browser.')
  ctx.imageSmoothingQuality = 'high'
  return { canvas, ctx }
}

/** A copy no longer than `edge`, and never too large for a phone. */
export function fitted(pic: Pic, edge = EDGE_MAX) {
  const [w, h] = sizeOf(pic)
  const scale = Math.min(1, edge / Math.max(w, h), Math.sqrt(AREA_MAX / (w * h)))
  const { canvas, ctx } = blank(w * scale, h * scale)
  ctx.drawImage(pic, 0, 0, canvas.width, canvas.height)
  return canvas
}

export async function readPicture(file: Blob) {
  const url = URL.createObjectURL(file)
  try {
    return fitted(await loadImage(url))
  } finally {
    URL.revokeObjectURL(url)
  }
}

type ComposeInput = {
  cutout: Pic
  /** The untouched picture, for the "blurred photo" paper. */
  original: Pic
  /** The visitor's own background picture, if any. */
  backgroundImage: Pic | null
  settings: EditorSettings
  /** Longest edge of the output. Omit for full size. */
  maxDimension?: number
  /** Put white under see-through areas, for JPG. */
  flatten?: boolean
  /** The mat draws the paper and the subject on separate layers. */
  only?: 'paper' | 'subject'
}

/** Draws the mat and every download, so what people see is what they get. */
export function compose({
  cutout,
  original,
  backgroundImage,
  settings,
  maxDimension = Infinity,
  flatten = false,
  only,
}: ComposeInput): HTMLCanvasElement {
  const [nw, nh] = sizeOf(cutout)
  const ratio = Math.min(1, maxDimension / Math.max(nw, nh))
  const { canvas, ctx } = blank(nw * ratio, nh * ratio)
  const { width: W, height: H } = canvas
  /** Keeps blur and shadow looking the same at any size. */
  const s = Math.max(W, H) / 1000
  const { background, adjustments, shadow } = settings

  if (only !== 'subject') {
    if (background.kind === 'color') {
      ctx.fillStyle = background.color
      ctx.fillRect(0, 0, W, H)
    } else if (background.kind === 'gradient') {
      const { stops } = gradientById(background.gradientId)
      const grad = ctx.createLinearGradient(0, 0, W, H)
      stops.forEach((stop, i) => grad.addColorStop(i / (stops.length - 1), stop))
      ctx.fillStyle = grad
      ctx.fillRect(0, 0, W, H)
    } else if (background.kind === 'image' && backgroundImage) {
      drawCover(ctx, backgroundImage, W, H)
    } else if (background.kind === 'blur') {
      // Blur a larger copy, so the soft edges fall outside the picture.
      const radius = background.blurAmount * s
      const edge = Math.ceil(radius * 3)
      const layer = blank(W + edge * 2, H + edge * 2)
      drawCover(layer.ctx, original, W + edge * 2, H + edge * 2)
      ctx.drawImage(blurred(layer.canvas, radius), -edge, -edge)
    } else if (flatten) {
      ctx.fillStyle = '#FFFFFF'
      ctx.fillRect(0, 0, W, H)
    }
  }
  if (only === 'paper') return canvas

  const sw = W * adjustments.scale
  const sh = H * adjustments.scale
  const x = (W - sw) / 2 + (adjustments.offsetX / 100) * W
  const y = (H - sh) / 2 + (adjustments.offsetY / 100) * H

  // The shadow gets its own layer with the subject punched back out, so the
  // colour settings below never touch it.
  if (shadow.enabled && shadow.opacity > 0) {
    const layer = blank(W, H)
    layer.ctx.shadowColor = `rgba(24, 12, 18, ${shadow.opacity / 100})`
    layer.ctx.shadowBlur = shadow.blur * s
    layer.ctx.shadowOffsetX = shadow.distance * 0.45 * s
    layer.ctx.shadowOffsetY = shadow.distance * s
    layer.ctx.drawImage(cutout, x, y, sw, sh)
    layer.ctx.shadowColor = 'transparent'
    layer.ctx.globalCompositeOperation = 'destination-out'
    layer.ctx.drawImage(cutout, x, y, sw, sh)
    ctx.drawImage(layer.canvas, 0, 0)
  }

  const { brightness, contrast, saturation, blur } = adjustments
  if (brightness === 100 && contrast === 100 && saturation === 100 && !blur) {
    ctx.drawImage(cutout, x, y, sw, sh)
    return canvas
  }
  let layer = blank(W, H)
  layer.ctx.drawImage(cutout, x, y, sw, sh)
  if (canFilter()) {
    const lit = blank(W, H)
    lit.ctx.filter = `brightness(${brightness}%) contrast(${contrast}%) saturate(${saturation}%)`
    lit.ctx.drawImage(layer.canvas, 0, 0)
    layer = lit
  } else {
    const pixels = layer.ctx.getImageData(0, 0, W, H)
    light(pixels.data, adjustments)
    layer.ctx.putImageData(pixels, 0, 0)
  }
  ctx.drawImage(blur ? blurred(layer.canvas, blur * s) : layer.canvas, 0, 0)
  return canvas
}

/* Safari has no canvas filters, so there the same effects are done by hand. */
let filters: boolean | null = null
const canFilter = () => (filters ??= typeof CanvasRenderingContext2D !== 'undefined' && 'filter' in CanvasRenderingContext2D.prototype)

function blurred(source: HTMLCanvasElement, radius: number) {
  const { width: W, height: H } = source
  const out = blank(W, H)
  if (canFilter()) {
    out.ctx.filter = `blur(${radius}px)`
    out.ctx.drawImage(source, 0, 0)
    return out.canvas
  }
  // Halve it until a pixel is about as wide as the blur, then grow it back.
  let small = source
  for (let left = radius; left > 1; left /= 2) {
    const next = blank(small.width / 2, small.height / 2)
    next.ctx.drawImage(small, 0, 0, next.canvas.width, next.canvas.height)
    small = next.canvas
  }
  while (small.width * 2 < W) {
    const next = blank(small.width * 2, small.height * 2)
    next.ctx.drawImage(small, 0, 0, next.canvas.width, next.canvas.height)
    small = next.canvas
  }
  out.ctx.drawImage(small, 0, 0, W, H)
  return out.canvas
}

function light(data: Uint8ClampedArray, { brightness, contrast, saturation }: Adjustments) {
  const b = brightness / 100
  const c = contrast / 100
  const s = saturation / 100
  const lift = 127.5 * (1 - c)
  const clip = (n: number) => (n < 0 ? 0 : n > 255 ? 255 : n)
  for (let i = 0; i < data.length; i += 4) {
    if (!data[i + 3]) continue
    const r = clip(clip(data[i] * b) * c + lift)
    const g = clip(clip(data[i + 1] * b) * c + lift)
    const l = clip(clip(data[i + 2] * b) * c + lift)
    const grey = (0.213 * r + 0.715 * g + 0.072 * l) * (1 - s)
    data[i] = grey + r * s
    data[i + 1] = grey + g * s
    data[i + 2] = grey + l * s
  }
}

/** Fills the picture edge to edge, centred. */
function drawCover(ctx: CanvasRenderingContext2D, pic: Pic, W: number, H: number) {
  const [iw, ih] = sizeOf(pic)
  const scale = Math.max(W / iw, H / ih)
  ctx.drawImage(pic, (W - iw * scale) / 2, (H - ih * scale) / 2, iw * scale, ih * scale)
}

export function canvasToBlob(canvas: HTMLCanvasElement, type: 'image/png' | 'image/jpeg') {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Could not build the image file.'))),
      type,
      type === 'image/jpeg' ? 0.92 : undefined,
    )
  })
}
