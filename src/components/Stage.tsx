import { useCallback, useEffect, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointer } from 'react'
import { compose, PREVIEW_MAX } from '@/lib/compose'
import { even } from '@/lib/outline'
import { sounds, wake } from '@/lib/sound'
import type { Adjustments, EditorSettings, Pic, Point, Stroke, Work } from '@/lib/types'

/** print: whole photo, ready to cut. working: finding the subject. cut: done. */
export type Phase = 'print' | 'working' | 'cut'
export type Tool = Stroke['tool']

type Props = {
  work: Work
  phase: Phase
  /** 0 – 1 while the photo is being worked on. */
  progress: number
  /** Cut without waiting for a hand on the scissors. */
  auto: boolean
  /** Changes whenever a brush stroke or undo has altered the cutout. */
  revision: number
  settings: EditorSettings
  backgroundImage: Pic | null
  zoom: number
  comparing: boolean
  brush: { tool: Tool; radius: number } | null
  onCut: () => void
  onAdjust: (patch: Partial<Adjustments>) => void
  onStroke: (stroke: Stroke, from: number, done: boolean) => void
}

const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
const clamp = (n: number, low: number, high: number) => Math.min(high, Math.max(low, n))
const FRAME: Point[] = [[0, 0.72], [0, 0], [1, 0], [1, 1], [0, 1], [0, 0.72]]

function show(target: HTMLCanvasElement | null, source: HTMLCanvasElement) {
  if (!target) return
  target.width = source.width
  target.height = source.height
  target.getContext('2d')?.drawImage(source, 0, 0)
}

export function Stage(props: Props) {
  const { work, phase, progress, auto, revision, settings, backgroundImage, zoom, comparing, brush } = props
  const board = useRef<HTMLDivElement>(null)
  const print = useRef<HTMLCanvasElement>(null)
  const scrap = useRef<HTMLCanvasElement>(null)
  const paper = useRef<HTMLCanvasElement>(null)
  const underneath = useRef<HTMLCanvasElement>(null)
  const subject = useRef<HTMLCanvasElement>(null)
  const ghost = useRef<HTMLCanvasElement>(null)
  const [room, setRoom] = useState({ w: 0, h: 0 })
  const [lifted, setLifted] = useState(false)

  useLayoutEffect(() => {
    const node = board.current
    if (!node) return
    const measure = () => setRoom({ w: node.clientWidth, h: node.clientHeight })
    measure()
    const watch = new ResizeObserver(measure)
    watch.observe(node)
    return () => watch.disconnect()
  }, [])

  // Leave a margin of mat round the photo for the scissors to live in.
  const { width, height } = work.original
  const gapX = room.w < 500 ? 24 : 72
  const gapY = room.w < 500 ? 24 : 44
  const scale = Math.max(0, Math.min((room.w - gapX * 2) / width, (room.h - gapY * 2) / height)) * zoom
  const w = Math.round(width * scale)
  const h = Math.round(height * scale)

  // Zoom in on the middle rather than the top left corner.
  useLayoutEffect(() => {
    const node = board.current
    if (node) node.scrollTo((node.scrollWidth - node.clientWidth) / 2, (node.scrollHeight - node.clientHeight) / 2)
  }, [zoom])

  /* The whole photo, and the scrap that falls away from round the subject */
  useEffect(() => {
    const small = compose({ cutout: work.original, original: work.original, backgroundImage: null, settings: PLAIN, maxDimension: PREVIEW_MAX })
    show(print.current, small)
    show(ghost.current, small)
  }, [work.original])

  const cutout = work.cut?.cutout
  useEffect(() => {
    if (!cutout) return
    const frame = requestAnimationFrame(() => {
      const dropped = lifted
        ? { ...settings, shadow: { enabled: true, opacity: Math.max(34, settings.shadow.opacity), blur: 34, distance: 30 } }
        : settings
      show(subject.current, compose({ cutout, original: work.original, backgroundImage: null, settings: dropped, maxDimension: PREVIEW_MAX, only: 'subject' }))
    })
    return () => cancelAnimationFrame(frame)
  }, [cutout, work.original, settings, lifted, revision])

  /* A new sheet of paper slides in over the old one */
  const { background } = settings
  const sheet = `${background.kind} ${background.kind === 'gradient' ? background.gradientId : ''}`
  const lastSheet = useRef(sheet)
  useEffect(() => {
    if (!cutout || !paper.current) return
    const changed = lastSheet.current !== sheet
    lastSheet.current = sheet
    if (changed && underneath.current) show(underneath.current, paper.current)
    show(paper.current, compose({ cutout, original: work.original, backgroundImage, settings, maxDimension: PREVIEW_MAX, only: 'paper' }))
    if (!changed) return
    const clear = () => underneath.current?.getContext('2d')?.clearRect(0, 0, 9999, 9999)
    if (calm()) return clear()
    if (background.kind === 'transparent') {
      const old = underneath.current?.animate([{ transform: 'none' }, { transform: 'translate(-4%, 160%) rotate(-7deg)' }], { duration: 420, easing: 'cubic-bezier(.5,0,.9,.6)' })
      if (old) old.onfinish = clear
      return
    }
    const slide = paper.current.animate([{ transform: 'translate(5%, 130%) rotate(7deg)' }, { transform: 'none' }], { duration: 460, easing: 'cubic-bezier(.2,.8,.25,1)' })
    slide.onfinish = clear
    // Settings and pictures only change what is on the sheet, not which sheet it is.
  }, [cutout, work.original, background, backgroundImage, sheet])

  /* The cut is finished: drop the scrap */
  const { onCut } = props
  const finish = useCallback(() => {
    if (scrap.current && print.current && cutout && !calm()) {
      show(scrap.current, print.current)
      const ctx = scrap.current.getContext('2d')
      if (ctx) {
        ctx.globalCompositeOperation = 'destination-out'
        ctx.drawImage(cutout, 0, 0, scrap.current.width, scrap.current.height)
      }
      scrap.current.style.visibility = 'visible'
      const fall = scrap.current.animate(
        [
          { transform: 'none', easing: 'ease-out' },
          { transform: 'translate(1%, 3%) rotate(2.5deg)', offset: 0.22, easing: 'cubic-bezier(.6,0,.9,.5)' },
          { transform: 'translate(-12%, 170%) rotate(-19deg)' },
        ],
        { duration: 1050 },
      )
      fall.onfinish = () => scrap.current && (scrap.current.style.visibility = 'hidden')
      subject.current?.animate([{ transform: 'none' }, { transform: 'scale(1.045) rotate(-1deg)', offset: 0.35 }, { transform: 'none' }], { duration: 700, easing: 'ease-in-out' })
    }
    sounds.drop()
    onCut()
  }, [cutout, onCut])

  const place = `translate(${settings.adjustments.offsetX}%, ${settings.adjustments.offsetY}%) scale(${settings.adjustments.scale})`

  return (
    <div className="mat">
      <Ruler {...room} />
      <div ref={board} className={zoom > 1 ? 'board zoomed' : 'board'}>
        <div className={`sheet ${phase}`} style={{ width: w, height: h }}>
          <canvas ref={underneath} className="layer" aria-hidden />
          <canvas ref={paper} className="layer" aria-hidden />
          <canvas ref={ghost} className="layer ghost" aria-hidden hidden={!brush || phase !== 'cut'} style={{ transform: place }} />
          <canvas ref={subject} className="layer cutting" role="img" aria-label="Your cutout" hidden={phase !== 'cut'} />
          <canvas ref={print} className="layer print" role="img" aria-label="The whole photo" hidden={phase === 'cut' && !comparing} />
          <canvas ref={scrap} className="layer scrap" aria-hidden />
          {phase === 'cut' && work.cut && !comparing && !brush && w > 0 && (
            <Mover box={work.cut.box} adjustments={settings.adjustments} w={w} h={h} onAdjust={props.onAdjust} onLift={setLifted} />
          )}
          {phase === 'cut' && brush && !comparing && <Brush {...brush} adjustments={settings.adjustments} w={w} h={h} onStroke={props.onStroke} />}
          {w > 0 && phase !== 'cut' && (
            <Cutter key={work.key} line={phase === 'print' && work.cut ? work.cut.outline : FRAME} w={w} h={h} progress={phase === 'working' ? progress : null} auto={auto} onDone={finish} />
          )}
        </div>
      </div>
    </div>
  )
}

const PLAIN: EditorSettings = {
  background: { kind: 'transparent', color: '#fff', gradientId: '', blurAmount: 0 },
  adjustments: { scale: 1, offsetX: 0, offsetY: 0, brightness: 100, contrast: 100, saturation: 100, blur: 0 },
  shadow: { enabled: false, opacity: 0, blur: 0, distance: 0 },
}

/** The printed grid of a cutting mat. */
function Ruler({ w, h }: { w: number; h: number }) {
  const step = w < 500 ? 32 : 44
  const across = Array.from({ length: Math.ceil(w / step) }, (_, i) => i)
  const down = Array.from({ length: Math.ceil(h / step) }, (_, i) => i)
  return (
    <svg className="ruler" width={w} height={h} aria-hidden>
      <path className="fine" d={across.map((i) => `M${i * step + 0.5} 0V${h}`).join('') + down.map((i) => `M0 ${i * step + 0.5}H${w}`).join('')} />
      <path className="bold" d={across.filter((i) => i % 4 === 0).map((i) => `M${i * step} 0V${h}`).join('') + down.filter((i) => i % 4 === 0).map((i) => `M0 ${i * step}H${w}`).join('')} />
      {across.filter((i) => i && i % 4 === 0).map((i) => <text key={i} x={i * step + 6} y={18}>{i}</text>)}
      {down.filter((i) => i && i % 4 === 0).map((i) => <text key={i} x={6} y={i * step + 18}>{i}</text>)}
    </svg>
  )
}

/* ---------------------------------------------------------------- scissors */

type CutterProps = { line: Point[]; w: number; h: number; progress: number | null; auto: boolean; onDone: () => void }

/** The dashed line, the slit behind the scissors, and the scissors themselves. */
function Cutter({ line, w, h, progress, auto, onDone }: CutterProps) {
  const svg = useRef<SVGSVGElement>(null)
  const ahead = useRef<SVGPathElement>(null)
  const slit = useRef<SVGPathElement>(null)
  const slitEdge = useRef<SVGPathElement>(null)
  const scissors = useRef<SVGGElement>(null)
  const top = useRef<SVGGElement>(null)
  const bottom = useRef<SVGGElement>(null)
  const at = useRef(0)
  const frame = useRef(0)
  const snipped = useRef(0)
  const drag = useRef<{ dx: number; dy: number; moved: boolean } | null>(null)
  const points = useRef<Point[]>([])
  const finished = useRef(false)

  const draw = useCallback((p: number, loud = false) => {
    at.current = p
    const all = points.current
    const last = all.length - 1
    const k = p * last
    const i = Math.min(last - 1, Math.floor(k))
    const f = k - i
    const [x, y] = [all[i][0] + (all[i + 1][0] - all[i][0]) * f, all[i][1] + (all[i + 1][1] - all[i][1]) * f]
    const tip = `${x.toFixed(1)} ${y.toFixed(1)}`
    const list = (from: Point[]) => from.map(([a, b]) => `L${a.toFixed(1)} ${b.toFixed(1)}`).join('')
    const opened = `M${all[0].join(' ')}${list(all.slice(1, i + 1))}L${tip}`
    slit.current?.setAttribute('d', opened)
    slitEdge.current?.setAttribute('d', opened)
    ahead.current?.setAttribute('d', `M${tip}${list(all.slice(i + 1))}`)
    // Look a little way back and ahead, so the scissors turn corners smoothly.
    const reach = Math.max(4, Math.round(last * 0.022))
    const a = all[clamp(i - reach, 0, last)]
    const b = all[clamp(i + reach, 0, last)]
    const turn = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI
    const size = clamp(w / 560, 0.62, 1.15)
    scissors.current?.setAttribute('transform', `translate(${tip}) rotate(${turn.toFixed(1)}) scale(${size.toFixed(2)})`)
    const travelled = (p * last * Math.hypot(all[1][0] - all[0][0], all[1][1] - all[0][1])) / 62
    const open = 5 + 17 * Math.abs(Math.cos(travelled * Math.PI))
    top.current?.setAttribute('transform', `rotate(${open.toFixed(1)} -58 0)`)
    bottom.current?.setAttribute('transform', `rotate(${(-open).toFixed(1)} -58 0)`)
    if (loud && Math.floor(travelled) !== snipped.current) sounds.snip()
    snipped.current = Math.floor(travelled)
  }, [w])

  const done = useCallback(() => {
    if (finished.current) return
    finished.current = true
    cancelAnimationFrame(frame.current)
    onDone()
  }, [onDone])

  const run = useCallback(
    (to: number, ms: number, then?: () => void) => {
      cancelAnimationFrame(frame.current)
      const from = at.current
      const start = performance.now()
      const step = (now: number) => {
        const t = clamp((now - start) / ms, 0, 1)
        const eased = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2
        draw(from + (to - from) * eased, true)
        if (t < 1) frame.current = requestAnimationFrame(step)
        else then?.()
      }
      frame.current = requestAnimationFrame(step)
    },
    [draw],
  )

  // A resize, or the real outline replacing the frame, redraws in place.
  const known = useRef(line)
  useLayoutEffect(() => {
    if (known.current !== line) at.current = 0
    known.current = line
    points.current = even(line.map(([x, y]) => [x * w, y * h]))
    draw(at.current)
  }, [line, w, h, draw])

  // While the model works, the scissors trim round the edge of the photo.
  useEffect(() => {
    if (progress === null) return
    if (calm()) draw(progress)
    else run(Math.max(at.current, progress), 900)
  }, [progress, draw, run])

  useEffect(() => {
    if (progress !== null) return
    if (auto) {
      if (calm()) done()
      else run(1, 2100 * (1 - at.current) + 300, done)
      return () => cancelAnimationFrame(frame.current)
    }
    if (calm()) return
    // One small snip on arrival shows what the scissors do.
    const hello = window.setTimeout(() => !drag.current && at.current === 0 && run(0.075, 900), 700)
    return () => {
      window.clearTimeout(hello)
      cancelAnimationFrame(frame.current)
    }
  }, [auto, progress, run, done])

  const pointer = (e: ReactPointer) => {
    const box = svg.current!.getBoundingClientRect()
    return [e.clientX - box.left, e.clientY - box.top]
  }
  const down = (e: ReactPointer<SVGGElement>) => {
    if (progress !== null || auto) return
    wake()
    cancelAnimationFrame(frame.current)
    e.currentTarget.setPointerCapture(e.pointerId)
    const [x, y] = pointer(e)
    const all = points.current
    const now = all[Math.round(at.current * (all.length - 1))]
    drag.current = { dx: x - now[0], dy: y - now[1], moved: false }
  }
  const move = (e: ReactPointer) => {
    const held = drag.current
    if (!held) return
    const [px, py] = pointer(e)
    // The hand starts on the handles and eases onto the line itself.
    if (held.moved) {
      held.dx *= 0.965
      held.dy *= 0.965
    }
    const [x, y] = [px - held.dx, py - held.dy]
    const all = points.current
    const last = all.length - 1
    const from = Math.round(at.current * last)
    let best = from
    let near = Math.hypot(all[from][0] - x, all[from][1] - y)
    if (near > 5) held.moved = true
    for (let i = from + 1; i <= Math.min(last, from + Math.round(last * 0.1)); i++) {
      const d = Math.hypot(all[i][0] - x, all[i][1] - y)
      if (d < near) [near, best] = [d, i]
    }
    if (best > from) draw(best / last, true)
    if (best / last > 0.97) {
      drag.current = null
      run(1, 160, done)
    }
  }
  const up = () => {
    const held = drag.current
    drag.current = null
    // A tap, rather than a drag, cuts the rest.
    if (held && !held.moved) run(1, 2100 * (1 - at.current) + 200, done)
  }

  return (
    <svg ref={svg} className="cutter" width={w} height={h} aria-hidden>
      <path ref={ahead} className={progress === null ? 'ahead' : 'ahead faint'} />
      <path ref={slitEdge} className="slit-edge" transform="translate(1.5 2)" />
      <path ref={slit} className="slit" />
      <g ref={scissors} className={progress === null && !auto ? 'scissors' : 'scissors busy'} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        <rect x="-190" y="-72" width="260" height="144" fill="transparent" />
        <g ref={top}><Half /></g>
        <g ref={bottom}><g transform="scale(1 -1)"><Half /></g></g>
        <circle cx="-58" r="6.5" className="pivot" />
      </g>
    </svg>
  )
}

function Half() {
  return (
    <>
      <path className="blade" d="M-76 5L-70-9Q-20-12 66 1Q0 8-54 9z" />
      <path className="shine" d="M-58-5Q-10-7 48 0Q0-1-58-1z" />
      <path className="shank" d="M-60 0Q-86-1-104-16" />
      <ellipse className="ring" cx="-136" cy="-31" rx="33" ry="21" transform="rotate(18 -136 -31)" />
    </>
  )
}

/* ------------------------------------------------------- moving the cutout */

type MoverProps = {
  box: { x: number; y: number; w: number; h: number }
  adjustments: Adjustments
  w: number
  h: number
  onAdjust: (patch: Partial<Adjustments>) => void
  onLift: (lifted: boolean) => void
}

function Mover({ box, adjustments, w, h, onAdjust, onLift }: MoverProps) {
  const held = useRef<{ x: number; y: number; from: Adjustments; reach: number; resize: boolean } | null>(null)
  const { scale, offsetX, offsetY } = adjustments
  const put = (at: number, offset: number) => ((at - 0.5) * scale + 0.5) * 100 + offset
  const centre = { x: (put(box.x + box.w / 2, offsetX) / 100) * w, y: (put(box.y + box.h / 2, offsetY) / 100) * h }

  const down = (e: ReactPointer<HTMLElement>, resize: boolean) => {
    e.stopPropagation()
    wake()
    e.currentTarget.setPointerCapture(e.pointerId)
    const frame = e.currentTarget.closest('.sheet')!.getBoundingClientRect()
    const reach = Math.hypot(e.clientX - frame.left - centre.x, e.clientY - frame.top - centre.y)
    held.current = { x: e.clientX, y: e.clientY, from: adjustments, reach: Math.max(20, reach), resize }
    onLift(true)
  }
  const move = (e: ReactPointer<HTMLElement>) => {
    const h0 = held.current
    if (!h0) return
    if (h0.resize) {
      const frame = e.currentTarget.closest('.sheet')!.getBoundingClientRect()
      const reach = Math.hypot(e.clientX - frame.left - centre.x, e.clientY - frame.top - centre.y)
      return onAdjust({ scale: clamp((h0.from.scale * reach) / h0.reach, 0.4, 2) })
    }
    onAdjust({
      offsetX: clamp(h0.from.offsetX + ((e.clientX - h0.x) / w) * 100, -50, 50),
      offsetY: clamp(h0.from.offsetY + ((e.clientY - h0.y) / h) * 100, -50, 50),
    })
  }
  const up = () => {
    if (held.current) onLift(false)
    held.current = null
  }
  const events = { onPointerMove: move, onPointerUp: up, onPointerCancel: up }

  return (
    <div
      className="mover"
      role="group"
      tabIndex={0}
      aria-label="Cutout. Arrow keys move it, plus and minus resize it."
      style={{ left: `${put(box.x, offsetX)}%`, top: `${put(box.y, offsetY)}%`, width: `${box.w * scale * 100}%`, height: `${box.h * scale * 100}%` }}
      onPointerDown={(e) => down(e, false)}
      {...events}
      onKeyDown={(e) => {
        const by = { ArrowLeft: [-2, 0], ArrowRight: [2, 0], ArrowUp: [0, -2], ArrowDown: [0, 2] }[e.key]
        if (by) onAdjust({ offsetX: clamp(offsetX + by[0], -50, 50), offsetY: clamp(offsetY + by[1], -50, 50) })
        else if (e.key === '+' || e.key === '=') onAdjust({ scale: clamp(scale + 0.05, 0.4, 2) })
        else if (e.key === '-') onAdjust({ scale: clamp(scale - 0.05, 0.4, 2) })
        else return
        e.preventDefault()
      }}
    >
      <span className="grip" onPointerDown={(e) => down(e, true)} {...events}>
        <svg viewBox="0 0 24 24" aria-hidden><path d="M7 7l10 10M17 9v8H9M7 13V7h6" /></svg>
      </span>
    </div>
  )
}

/* ---------------------------------------------------------------- touch-up */

type BrushProps = { tool: Tool; radius: number; adjustments: Adjustments; w: number; h: number; onStroke: Props['onStroke'] }

function Brush({ tool, radius, adjustments, w, h, onStroke }: BrushProps) {
  const [tip, setTip] = useState<Point | null>(null)
  const stroke = useRef<Stroke | null>(null)
  const size = radius * 2 * Math.max(w, h)

  const point = (e: ReactPointer<HTMLElement>): Point => {
    const box = e.currentTarget.getBoundingClientRect()
    return [(e.clientX - box.left) / box.width, (e.clientY - box.top) / box.height]
  }
  // Undo the cutout's own size and place, to find the same spot in the photo.
  const inPhoto = ([x, y]: Point): Point => [
    (x - 0.5 - adjustments.offsetX / 100) / adjustments.scale + 0.5,
    (y - 0.5 - adjustments.offsetY / 100) / adjustments.scale + 0.5,
  ]

  return (
    <div
      className="brush"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId)
        const p = point(e)
        setTip(p)
        stroke.current = { tool, radius: radius / adjustments.scale, points: [inPhoto(p)] }
        onStroke(stroke.current, 0, false)
      }}
      onPointerMove={(e) => {
        const p = point(e)
        setTip(p)
        if (!stroke.current) return
        stroke.current.points.push(inPhoto(p))
        onStroke(stroke.current, stroke.current.points.length - 1, false)
      }}
      onPointerUp={() => {
        if (stroke.current) onStroke(stroke.current, stroke.current.points.length, true)
        stroke.current = null
      }}
      onPointerCancel={() => {
        if (stroke.current) onStroke(stroke.current, stroke.current.points.length, true)
        stroke.current = null
      }}
      onPointerLeave={() => setTip(null)}
    >
      {tip && <span className={`tip ${tool}`} style={{ left: `${tip[0] * 100}%`, top: `${tip[1] * 100}%`, width: size, height: size }} />}
    </div>
  )
}
