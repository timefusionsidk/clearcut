import { useCallback, useEffect, useRef, useState } from 'react'
import { canvasToBlob, compose, readPicture, SMALL_MAX } from '@/lib/compose'
import { ACCEPT_ATTR, DEFAULT_SETTINGS } from '@/lib/defaults'
import { buildFilename, openMobileDownloadTarget, saveBlob } from '@/lib/download'
import { traceOutline } from '@/lib/outline'
import { removeBackground } from '@/lib/removal'
import { sampleWork } from '@/lib/sample'
import { isMuted, setMuted, wake } from '@/lib/sound'
import { paint, replay } from '@/lib/touchup'
import { validateFile } from '@/lib/validate'
import type { EditorSettings, Stroke, Work } from '@/lib/types'
import { Drawer, Switch, type Tab } from './Drawer'
import { Header } from './Shell'
import { Stage, type Phase, type Tool } from './Stage'

type Busy = { stage: 'opening' | 'loading' | 'cutting'; percent: number }

export function Studio() {
  const [work, setWork] = useState<Work | null>(null)
  const [phase, setPhase] = useState<Phase>('print')
  const [busy, setBusy] = useState<Busy>({ stage: 'opening', percent: 0 })
  const [auto, setAuto] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [settings, setSettings] = useState<EditorSettings>(DEFAULT_SETTINGS)
  const [backdrop, setBackdrop] = useState<{ url: string; picture: HTMLCanvasElement } | null>(null)
  const [tab, setTab] = useState<Tab>('paper')
  const [brush, setBrush] = useState<{ tool: Tool; radius: number }>({ tool: 'snip', radius: 0.035 })
  const [strokes, setStrokes] = useState<Stroke[]>([])
  const [revision, setRevision] = useState(0)
  const [zoom, setZoom] = useState(1)
  const [comparing, setComparing] = useState(false)
  const [format, setFormat] = useState<'png' | 'jpg'>('png')
  const [size, setSize] = useState<'full' | 'small'>('full')
  const [saving, setSaving] = useState(false)
  const [note, setNote] = useState<string | null>(null)
  const [over, setOver] = useState(false)
  const [muted, setMutedState] = useState(isMuted)

  const picker = useRef<HTMLInputElement>(null)
  const top = useRef<HTMLElement>(null)
  const task = useRef(0)
  /** The model's own cutout, kept so brush strokes can be undone. */
  const clean = useRef<HTMLCanvasElement | null>(null)

  const start = useCallback((next: Work, to: Phase) => {
    clean.current = null
    setStrokes([])
    setSettings(DEFAULT_SETTINGS)
    setTab('paper')
    setZoom(1)
    setNote(null)
    setComparing(false)
    setAuto(false)
    setWork(next)
    setPhase(to)
  }, [])

  const showSample = useCallback(async () => {
    const id = ++task.current
    const sample = await sampleWork(id)
    if (id === task.current) start(sample, 'print')
  }, [start])

  useEffect(() => {
    void showSample()
  }, [showSample])

  const take = useCallback(
    async (file: File) => {
      const invalid = validateFile(file)
      if (invalid) return setError(invalid.message)
      wake()
      setError(null)
      const id = ++task.current
      const current = () => id === task.current
      const fail = (message: string) => {
        setError(message)
        void showSample()
      }

      let original: HTMLCanvasElement
      try {
        original = await readPicture(file)
      } catch {
        if (current()) setError('That picture could not be opened. It may be damaged.')
        return
      }
      if (!current()) return
      const next: Work = { key: id, sample: false, name: file.name || 'picture.png', original, cut: null }
      setBusy({ stage: 'opening', percent: 0 })
      start(next, 'working')
      if (top.current && window.scrollY > window.innerHeight / 2) top.current.scrollIntoView()

      try {
        const cutout = await removeBackground(original, (stage, percent) => current() && setBusy({ stage, percent }))
        if (!current()) return
        const traced = traceOutline(cutout)
        if (!traced) return fail('I couldn’t find a clear subject in that photo. Photos of people work best.')
        setWork({ ...next, cut: { cutout, ...traced } })
        setAuto(true)
        setPhase('print')
      } catch (reason) {
        if (!current()) return
        console.error('[ClearCut] could not cut the photo', reason)
        fail('This device couldn’t cut that photo. Check your connection, or try a newer browser.')
      }
    },
    [showSample, start],
  )

  /* Paste or drop a photo anywhere */
  useEffect(() => {
    const has = (e: DragEvent) => e.dataTransfer?.types.includes('Files')
    const drag = (e: DragEvent) => {
      if (!has(e)) return
      e.preventDefault()
      setOver(true)
    }
    const leave = (e: DragEvent) => !e.relatedTarget && setOver(false)
    const drop = (e: DragEvent) => {
      if (!has(e)) return
      e.preventDefault()
      setOver(false)
      const file = e.dataTransfer?.files[0]
      if (file) void take(file)
    }
    const paste = (e: ClipboardEvent) => {
      const file = e.clipboardData?.files[0]
      if (file) void take(file)
    }
    window.addEventListener('dragover', drag)
    window.addEventListener('dragleave', leave)
    window.addEventListener('drop', drop)
    window.addEventListener('paste', paste)
    return () => {
      window.removeEventListener('dragover', drag)
      window.removeEventListener('dragleave', leave)
      window.removeEventListener('drop', drop)
      window.removeEventListener('paste', paste)
    }
  }, [take])

  const patch = <K extends keyof EditorSettings>(part: K) => (change: Partial<EditorSettings[K]>) =>
    setSettings((s) => ({ ...s, [part]: { ...s[part], ...change } }))

  const pickBackdrop = async (file: File) => {
    const invalid = validateFile(file)
    if (invalid) return setNote(invalid.message)
    try {
      const picture = await readPicture(file)
      if (backdrop) URL.revokeObjectURL(backdrop.url)
      setBackdrop({ url: URL.createObjectURL(file), picture })
      patch('background')({ kind: 'image' })
      setNote(null)
    } catch {
      setNote('That background photo could not be opened.')
    }
  }

  /* Touch-up */
  const cut = work?.cut
  const onStroke = (stroke: Stroke, from: number, done: boolean) => {
    if (!work || !cut) return
    if (!clean.current) clean.current = replay(cut.cutout, work.original, [])
    if (!done) {
      paint(cut.cutout, work.original, stroke, from)
      setRevision((n) => n + 1)
    } else setStrokes((all) => [...all, stroke])
  }
  const undo = () => {
    if (!work || !cut || !clean.current) return
    const left = strokes.slice(0, -1)
    setStrokes(left)
    setWork({ ...work, cut: { ...cut, cutout: replay(clean.current, work.original, left) } })
  }

  const onCut = useCallback(() => {
    setPhase('cut')
    setAuto(false)
  }, [])

  const save = async () => {
    if (!work || !cut) return
    // Has to open before any waiting, or iPhones block it.
    const target = openMobileDownloadTarget()
    setSaving(true)
    setNote(null)
    try {
      const jpg = format === 'jpg'
      const picture = compose({
        cutout: cut.cutout,
        original: work.original,
        backgroundImage: backdrop?.picture ?? null,
        settings,
        maxDimension: size === 'full' ? undefined : SMALL_MAX,
        flatten: jpg,
      })
      const blob = await canvasToBlob(picture, jpg ? 'image/jpeg' : 'image/png')
      saveBlob(blob, buildFilename(work.name, format), target)
      if (target) setNote('Your picture opened in a new tab. Tap Share, then Save Image.')
    } catch {
      target?.close()
      setNote('That file could not be made. Try the smaller size.')
    } finally {
      setSaving(false)
    }
  }

  // Using the drawer early finishes the cut, so there is something to work on.
  const cutFirst = <T,>(change: (value: T) => void) => (value: T) => {
    if (phase === 'print') setAuto(true)
    change(value)
  }

  const { width = 0, height = 0 } = work?.original ?? {}
  const canShrink = Math.max(width, height) > SMALL_MAX
  const shrink = size === 'small' && canShrink ? SMALL_MAX / Math.max(width, height) : 1
  const own = work && !work.sample
  const progress = busy.stage === 'opening' ? 0.03 : busy.stage === 'loading' ? 0.05 + busy.percent * 0.0065 : 0.96
  const touchUp = () => {
    setTab('touch')
    // On a phone the photo and brushes sit further down the page.
    if (window.innerWidth <= 860) top.current?.querySelector('.mat')?.scrollIntoView({ behavior: 'smooth' })
  }
  const choose = () => picker.current?.click()

  return (
    <>
      <section className={over ? 'studio over' : 'studio'} ref={top}>
        <Header>
          <button
            type="button"
            className="sound"
            aria-pressed={!muted}
            aria-label="Sound"
            title={muted ? 'Turn sound on' : 'Turn sound off'}
            onClick={() => {
              setMuted(!muted)
              setMutedState(!muted)
              wake()
            }}
          >
            <svg viewBox="0 0 24 24" aria-hidden>
              <path className="solid" d="M4 9.500h3.500L12 5.500v13l-4.5-4H4z" />
              <path d={muted ? 'M16 9.500l5 5M21 9.500l-5 5' : 'M15.5 9q2.5 3 0 6M18.5 6.500q4.5 5.5 0 11'} />
            </svg>
          </button>
        </Header>

        <div className="words">
          {!own && (
            <>
              <h1>Cut it out.</h1>
              <p>ClearCut removes the background from your photo, free. It works on your own device, so your photo is never uploaded.</p>
              <div className="pick">
                <button type="button" className="primary" onClick={choose}>Choose a photo</button>
                <span className="hint">or drop or paste one anywhere</span>
              </div>
              {error && <p className="error" role="alert">{error}</p>}
              <div className="aside">
                {phase === 'cut' ? (
                  <>
                    <p>Now drag the cactus, or slide some paper under it.</p>
                    <button type="button" className="text" onClick={() => void showSample()}>Put it back</button>
                  </>
                ) : (
                  <>
                    <p>Drag the scissors along the dashed line to try it.</p>
                    <button type="button" className="text" disabled={auto || !work} onClick={() => { wake(); setAuto(true) }}>Cut it for me</button>
                  </>
                )}
              </div>
            </>
          )}

          {own && phase !== 'cut' && (
            <>
              <h1>Hold still.</h1>
              <p role="status">
                {phase === 'print'
                  ? 'Found it. Cutting now.'
                  : busy.stage === 'loading'
                    ? 'Fetching the scissors. This happens only on the first photo.'
                    : 'Looking for the edges of your subject.'}
              </p>
              {phase === 'working' && busy.stage === 'loading' && <p className="percent" aria-hidden>{Math.round(busy.percent)}%</p>}
              <div className="pick"><button type="button" className="line" onClick={() => void showSample()}>Cancel</button></div>
              {error && <p className="error" role="alert">{error}</p>}
            </>
          )}

          {own && phase === 'cut' && (
            <>
              <h1>Clean cut.</h1>
              <div className="saving">
                <Switch label="Save as" value={format} options={[['png', 'PNG'], ['jpg', 'JPG']]} onChange={setFormat} />
                {canShrink && <Switch label="Size" value={size} options={[['full', 'Full'], ['small', 'Smaller']]} onChange={setSize} />}
              </div>
              <p className="detail">
                {Math.round(width * shrink)} × {Math.round(height * shrink)} px.{' '}
                {settings.background.kind === 'transparent' && (format === 'png' ? 'The background stays see-through.' : 'JPG can’t be see-through, so the background will be white.')}
              </p>
              <div className="pick">
                <button type="button" className="primary" disabled={saving} onClick={() => void save()}>{saving ? 'Saving' : 'Download'}</button>
                <button type="button" className="line" onClick={choose}>New photo</button>
              </div>
              {tab !== 'touch' && (
                <p>
                  Not quite right? <button type="button" className="text" onClick={touchUp}>Touch it up</button>
                </p>
              )}
              {(note || error) && <p className="error" role="alert">{note || error}</p>}
            </>
          )}
          {phase === 'cut' && (
            <div className="view">
              <button
                type="button"
                aria-pressed={comparing}
                onPointerDown={() => setComparing(true)}
                onPointerUp={() => setComparing(false)}
                onPointerLeave={() => setComparing(false)}
                onPointerCancel={() => setComparing(false)}
                onContextMenu={(e) => e.preventDefault()}
                onKeyDown={(e) => {
                  if (e.key !== 'Enter' && e.key !== ' ') return
                  e.preventDefault()
                  if (!e.repeat) setComparing((c) => !c)
                }}
                onBlur={() => setComparing(false)}
              >
                Hold to see the photo
              </button>
              <button type="button" aria-label="Zoom out" disabled={zoom <= 1} onClick={() => setZoom((z) => Math.max(1, z - 0.5))}>−</button>
              <button type="button" aria-label="Zoom in" disabled={zoom >= 4} onClick={() => setZoom((z) => Math.min(4, z + 0.5))}>+</button>
            </div>
          )}
          <input
            ref={picker}
            type="file"
            accept={ACCEPT_ATTR}
            aria-label="Choose a photo to cut out"
            hidden
            onChange={(e) => {
              const file = e.target.files?.[0]
              if (file) void take(file)
              e.target.value = ''
            }}
          />
        </div>

        {work ? (
          <Stage
            work={work}
            phase={phase}
            progress={progress}
            auto={auto}
            revision={revision}
            settings={settings}
            backgroundImage={backdrop?.picture ?? null}
            zoom={zoom}
            comparing={comparing}
            brush={tab === 'touch' ? brush : null}
            onCut={onCut}
            onAdjust={patch('adjustments')}
            onStroke={onStroke}
          />
        ) : (
          <div className="mat" />
        )}

      </section>

      <Drawer
        tab={tab}
        onTab={setTab}
        settings={settings}
        onBackground={cutFirst(patch('background'))}
        onAdjust={cutFirst(patch('adjustments'))}
        onShadow={cutFirst(patch('shadow'))}
        backdrop={backdrop?.url ?? null}
        onBackdrop={cutFirst((file: File) => void pickBackdrop(file))}
        brush={brush}
        onBrush={cutFirst((change: Partial<typeof brush>) => setBrush((b) => ({ ...b, ...change })))}
        strokes={strokes.length}
        onUndo={undo}
        disabled={phase === 'working' || !work}
      />
    </>
  )
}
