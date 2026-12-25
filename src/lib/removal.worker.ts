/// <reference lib="webworker" />
import { env, pipeline, RawImage, type BackgroundRemovalPipeline } from '@huggingface/transformers'

// MODNet is Apache-2.0 and far lighter than the alternatives. The browser
// fetches it from the Hugging Face CDN the first time, then keeps it.
const MODEL_ID = 'Xenova/modnet'
env.allowLocalModels = false
env.useBrowserCache = true

type Ask = { id: number; pixels: ImageData }
const post = (message: unknown, transfer: Transferable[] = []) =>
  (self as unknown as DedicatedWorkerGlobalScope).postMessage(message, transfer)

let model: Promise<BackgroundRemovalPipeline> | null = null
function load() {
  model ??= (
    // WebAssembly works in every current browser and needs no graphics card.
    pipeline('background-removal', MODEL_ID, {
      device: 'wasm',
      progress_callback: (event) => {
        // The other files are tiny; only the model is worth a percentage.
        if (event.status === 'progress' && event.file.endsWith('.onnx')) post({ loading: event.progress })
      },
    }) as Promise<BackgroundRemovalPipeline>
  ).catch((error) => {
    model = null
    throw error
  })
  return model
}

self.onmessage = async ({ data: { id, pixels } }: MessageEvent<Ask>) => {
  try {
    const remover = await load()
    post({ id, cutting: true })
    const output = await remover(new RawImage(pixels.data, pixels.width, pixels.height, 4))
    const mask = new Uint8ClampedArray(output.width * output.height)
    for (let i = 0; i < mask.length; i++) mask[i] = output.data[i * 4 + 3]
    post({ id, mask, width: output.width, height: output.height }, [mask.buffer])
  } catch (error) {
    post({ id, error: String(error) })
  }
}
