import { blank, fitted } from './compose'

/** The model looks at a small copy, which saves memory on phones. */
const LOOK_AT = 1280

export type Progress = (stage: 'loading' | 'cutting', percent: number) => void
type Reply = { id?: number; loading?: number; cutting?: boolean; error?: string; mask?: Uint8ClampedArray<ArrayBuffer>; width?: number; height?: number }

let worker: Worker | null = null
let count = 0

/**
 * Finds the subject on this device and returns the full-size picture with
 * everything else see-through. It runs off the main thread, so the page keeps moving.
 */
export function removeBackground(original: HTMLCanvasElement, onProgress: Progress): Promise<HTMLCanvasElement> {
  const id = ++count
  const small = fitted(original, LOOK_AT)
  // See-through areas would read as black, so look at them on white.
  const seen = blank(small.width, small.height)
  seen.ctx.fillStyle = '#fff'
  seen.ctx.fillRect(0, 0, small.width, small.height)
  seen.ctx.drawImage(small, 0, 0)
  const pixels = seen.ctx.getImageData(0, 0, small.width, small.height)

  worker ??= new Worker(new URL('./removal.worker.ts', import.meta.url), { type: 'module' })
  const w = worker
  return new Promise((resolve, reject) => {
    const done = () => {
      w.removeEventListener('message', onMessage)
      w.removeEventListener('error', onError)
    }
    const onError = () => {
      done()
      w.terminate()
      if (worker === w) worker = null
      reject(new Error('The cutting worker could not start.'))
    }
    const onMessage = ({ data }: MessageEvent<Reply>) => {
      if (data.loading !== undefined) return onProgress('loading', data.loading)
      if (data.id !== id) return
      if (data.cutting) return onProgress('cutting', 0)
      done()
      if (!data.mask) return reject(new Error(data.error))
      resolve(applyMask(original, data.mask, data.width!, data.height!))
    }
    w.addEventListener('message', onMessage)
    w.addEventListener('error', onError)
    w.postMessage({ id, pixels }, [pixels.data.buffer])
  })
}

function applyMask(original: HTMLCanvasElement, mask: Uint8ClampedArray, width: number, height: number) {
  const stencil = blank(width, height)
  const image = stencil.ctx.createImageData(width, height)
  for (let i = 0; i < mask.length; i++) image.data[i * 4 + 3] = mask[i]
  stencil.ctx.putImageData(image, 0, 0)

  const { canvas, ctx } = blank(original.width, original.height)
  ctx.drawImage(original, 0, 0)
  ctx.globalCompositeOperation = 'destination-in'
  ctx.drawImage(stencil.canvas, 0, 0, canvas.width, canvas.height)
  return canvas
}
