export type BackgroundKind = 'transparent' | 'color' | 'gradient' | 'image' | 'blur'

export type Gradient = {
  id: string
  name: string
  /** Colour stops, top left to bottom right. */
  stops: [string, string] | [string, string, string]
}

export type Adjustments = {
  scale: number // 0.4 – 2
  offsetX: number // -50 – 50, percent of the picture's width
  offsetY: number
  brightness: number // 50 – 150 (%)
  contrast: number
  saturation: number
  blur: number // 0 – 12 (px at 1000px wide)
}

export type Shadow = {
  enabled: boolean
  opacity: number // 0 – 100
  blur: number // 0 – 80
  distance: number // 0 – 60
}

export type Background = {
  kind: BackgroundKind
  color: string
  gradientId: string
  /** Strength of the "blurred photo" paper. */
  blurAmount: number
}

export type EditorSettings = {
  background: Background
  adjustments: Adjustments
  shadow: Shadow
}

export type AppError = { code: string; message: string }

/** A picture that can be drawn and has a known size. */
export type Pic = HTMLImageElement | HTMLCanvasElement

/** 0 – 1 across and down the picture. */
export type Point = [number, number]
export type Box = { x: number; y: number; w: number; h: number }

/** The picture on the mat. */
export type Work = {
  key: number
  sample: boolean
  name: string
  original: HTMLCanvasElement
  /** Missing until the model has found the subject. */
  cut: { cutout: HTMLCanvasElement; outline: Point[]; box: Box } | null
}

/** A touch-up brush stroke, in the picture's own 0 – 1 space. */
export type Stroke = { tool: 'snip' | 'stick'; radius: number; points: Point[] }
