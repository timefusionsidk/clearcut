import { ACCEPTED_TYPES, MAX_BYTES } from './defaults'
import type { AppError } from './types'

export function validateFile(file: File): AppError | null {
  if (!ACCEPTED_TYPES.includes(file.type.toLowerCase())) {
    return { code: 'bad_type', message: 'That isn’t a picture I can cut. Try a JPG, PNG or WebP.' }
  }
  if (file.size > MAX_BYTES) {
    return { code: 'too_large', message: 'That picture is over 10 MB. Try a smaller copy.' }
  }
  if (file.size < 128) {
    return { code: 'bad_request', message: 'That file looks empty. Try another picture.' }
  }
  return null
}
