import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { DEFAULT_SETTINGS } from '@/lib/defaults'
import { GRADIENTS } from '@/lib/gradients'
import { sounds, wake } from '@/lib/sound'
import type { Adjustments, Background, EditorSettings, Shadow } from '@/lib/types'
import type { Tool } from './Stage'

export type Tab = 'paper' | 'place' | 'light' | 'shadow' | 'touch'
const TABS: [Tab, string][] = [
  ['paper', 'Paper'],
  ['place', 'Size and place'],
  ['light', 'Light'],
  ['shadow', 'Shadow'],
  ['touch', 'Touch up'],
]
const SOLID = [
  ['White', '#FFFFFF'],
  ['Soft grey', '#EFEDEA'],
  ['Black', '#141416'],
  ['Pink', '#FF94BB'],
  ['Yellow', '#FFC21F'],
  ['Blue', '#2348EF'],
]

type Props = {
  tab: Tab
  onTab: (tab: Tab) => void
  settings: EditorSettings
  onBackground: (patch: Partial<Background>) => void
  onAdjust: (patch: Partial<Adjustments>) => void
  onShadow: (patch: Partial<Shadow>) => void
  backdrop: string | null
  onBackdrop: (file: File) => void
  brush: { tool: Tool; radius: number }
  onBrush: (patch: Partial<{ tool: Tool; radius: number }>) => void
  strokes: number
  onUndo: () => void
  disabled: boolean
}

const D = DEFAULT_SETTINGS

export function Drawer(props: Props) {
  const { tab, onTab, settings, onBackground, onAdjust, onShadow, brush, onBrush, strokes, onUndo, disabled } = props
  const { adjustments: a, shadow } = settings
  const tabs = useRef<HTMLDivElement>(null)

  // Five tabs don't fit across a phone, so keep the open one in view.
  useEffect(() => {
    const strip = tabs.current
    const open = strip?.querySelector<HTMLElement>('[aria-selected=true]')
    if (strip && open) strip.scrollTo({ left: open.offsetLeft - (strip.clientWidth - open.clientWidth) / 2, behavior: 'smooth' })
  }, [tab])

  return (
    <section className="drawer" aria-label="Editing drawer">
      <div className="tabs" role="tablist" aria-label="Edit" ref={tabs}>
        {TABS.map(([id, name], i) => (
          <button
            key={id}
            type="button"
            role="tab"
            id={`tab-${id}`}
            aria-selected={tab === id}
            aria-controls="drawer-panel"
            tabIndex={tab === id ? 0 : -1}
            onClick={() => onTab(id)}
            onKeyDown={(e) => {
              const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
              if (!step) return
              const next = (i + step + TABS.length) % TABS.length
              onTab(TABS[next][0])
              tabs.current?.querySelectorAll('button')[next].focus()
            }}
          >
            {name}
          </button>
        ))}
      </div>

      <fieldset className={`panel with-${tab}`} id="drawer-panel" role="tabpanel" aria-labelledby={`tab-${tab}`} disabled={disabled}>
        {tab === 'paper' && <Papers {...props} onBackground={onBackground} />}

        {tab === 'place' && (
          <>
            <Dial label="Size" unit="%" value={Math.round(a.scale * 100)} min={40} max={200} reset={100} onChange={(v) => onAdjust({ scale: v / 100 })} />
            <Dial label="Left and right" value={Math.round(a.offsetX)} min={-50} max={50} reset={0} onChange={(v) => onAdjust({ offsetX: v })} />
            <Dial label="Up and down" value={Math.round(a.offsetY)} min={-50} max={50} reset={0} onChange={(v) => onAdjust({ offsetY: v })} />
          </>
        )}

        {tab === 'light' && (
          <>
            <Dial label="Brightness" unit="%" value={a.brightness} min={50} max={150} reset={100} onChange={(v) => onAdjust({ brightness: v })} />
            <Dial label="Contrast" unit="%" value={a.contrast} min={50} max={150} reset={100} onChange={(v) => onAdjust({ contrast: v })} />
            <Dial label="Colour" unit="%" value={a.saturation} min={0} max={200} reset={100} onChange={(v) => onAdjust({ saturation: v })} />
            <Dial label="Blur" value={a.blur} min={0} max={12} step={0.5} reset={0} onChange={(v) => onAdjust({ blur: v })} />
          </>
        )}

        {tab === 'shadow' && (
          <>
            <Switch
              label="Shadow"
              value={shadow.enabled ? 'on' : 'off'}
              options={[['off', 'Off'], ['on', 'On']]}
              onChange={(v) => onShadow({ enabled: v === 'on' })}
            />
            <Dial label="Strength" unit="%" value={shadow.opacity} min={0} max={100} reset={D.shadow.opacity} onChange={(v) => onShadow({ enabled: true, opacity: v })} />
            <Dial label="Softness" value={shadow.blur} min={0} max={80} reset={D.shadow.blur} onChange={(v) => onShadow({ enabled: true, blur: v })} />
            <Dial label="Height" value={shadow.distance} min={0} max={60} reset={D.shadow.distance} onChange={(v) => onShadow({ enabled: true, distance: v })} />
          </>
        )}

        {tab === 'touch' && (
          <>
            <Switch
              label="Brush"
              value={brush.tool}
              options={[['snip', 'Snip away'], ['stick', 'Stick back']]}
              onChange={(tool) => onBrush({ tool })}
            />
            <Dial label="Brush size" value={Math.round(brush.radius * 1000)} min={6} max={120} reset={35} onChange={(v) => onBrush({ radius: v / 1000 })} />
            <button type="button" className="line" disabled={!strokes} onClick={onUndo}>Undo</button>
            <p className="tip-text">{brush.tool === 'snip' ? 'Rub over anything the scissors missed.' : 'Rub over the faint photo to bring parts back.'}</p>
          </>
        )}
      </fieldset>
    </section>
  )
}

function Papers({ settings, onBackground, backdrop, onBackdrop }: Props) {
  const file = useRef<HTMLInputElement>(null)
  const [own, setOwn] = useState('#17A868')
  const { kind, color, gradientId, blurAmount } = settings.background
  const solid = SOLID.some(([, value]) => value === color.toUpperCase())
  const pick = (patch: Partial<Background>) => {
    wake()
    sounds.paper()
    onBackground(patch)
  }

  return (
    <>
      <div className="papers">
        <Paper name="Clear" checks on={kind === 'transparent'} onClick={() => pick({ kind: 'transparent' })} />
        {SOLID.map(([name, value]) => (
          <Paper key={name} name={name} fill={value} dark={name === 'Black' || name === 'Blue'} on={kind === 'color' && color.toUpperCase() === value} onClick={() => pick({ kind: 'color', color: value })} />
        ))}
        <label className={kind === 'color' && !solid ? 'paper any on' : 'paper any'}>
          <span>Any colour</span>
          <input
            type="color"
            aria-label="Pick any paper colour"
            value={own}
            onClick={() => pick({ kind: 'color', color: own })}
            onChange={(e) => {
              setOwn(e.target.value)
              onBackground({ kind: 'color', color: e.target.value })
            }}
          />
          <i style={{ background: own }} />
        </label>
        {GRADIENTS.map((g) => (
          <Paper key={g.id} name={g.name} fill={`linear-gradient(150deg, ${g.stops.join(', ')})`} dark={g.id === 'ink'} on={kind === 'gradient' && gradientId === g.id} onClick={() => pick({ kind: 'gradient', gradientId: g.id })} />
        ))}
        <Paper name="Blurred photo" fill="radial-gradient(circle at 25% 75%, #ff8a3c, transparent 55%), radial-gradient(circle at 80% 70%, #e2447a, transparent 60%), #ffd55c" on={kind === 'blur'} onClick={() => pick({ kind: 'blur' })} />
        <Paper
          name={backdrop && kind === 'image' ? 'Swap photo' : 'Your photo'}
          fill={backdrop ? `center / cover url(${backdrop})` : undefined}
          plus={!backdrop}
          dark={Boolean(backdrop)}
          on={kind === 'image'}
          onClick={() => (backdrop && kind !== 'image' ? pick({ kind: 'image' }) : file.current?.click())}
        />
        <input
          ref={file}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          aria-label="Choose a background photo"
          hidden
          onChange={(e) => {
            const chosen = e.target.files?.[0]
            if (chosen) onBackdrop(chosen)
            e.target.value = ''
          }}
        />
      </div>
      {kind === 'blur' && <Dial label="Blur" value={blurAmount} min={2} max={40} reset={D.background.blurAmount} onChange={(v) => onBackground({ blurAmount: v })} />}
    </>
  )
}

type PaperProps = { name: string; fill?: string; checks?: boolean; dark?: boolean; plus?: boolean; on: boolean; onClick: () => void }
function Paper({ name, fill, checks, dark, plus, on, onClick }: PaperProps) {
  const look = ['paper', on && 'on', checks && 'checks', dark && 'dark', plus && 'plus'].filter(Boolean).join(' ')
  return (
    <button type="button" className={look} aria-pressed={on} style={fill ? { background: fill } : undefined} onClick={onClick}>
      <span>{name}</span>
    </button>
  )
}

type DialProps = { label: string; value: number; min: number; max: number; step?: number; unit?: string; reset: number; onChange: (value: number) => void }
function Dial({ label, value, min, max, step = 1, unit = '', reset, onChange }: DialProps) {
  return (
    <div className="dial">
      <label>
        {label} <output>{value}{unit}</output>
        <input type="range" min={min} max={max} step={step} value={value} style={{ '--at': `${((value - min) / (max - min)) * 100}%` } as CSSProperties} onChange={(e) => onChange(Number(e.target.value))} />
      </label>
      <button type="button" className="reset" hidden={value === reset} onClick={() => onChange(reset)} aria-label={`Reset ${label.toLowerCase()}`}>Reset</button>
    </div>
  )
}

type SwitchProps<T extends string> = { label: string; value: T; options: [T, ReactNode][]; onChange: (value: T) => void }
export function Switch<T extends string>({ label, value, options, onChange }: SwitchProps<T>) {
  return (
    <div className="choice">
      <span className="name">{label}</span>
      <div className="switch" role="group" aria-label={label}>
        {options.map(([id, name]) => (
          <button key={id} type="button" aria-pressed={value === id} onClick={() => onChange(id)}>{name}</button>
        ))}
      </div>
    </div>
  )
}
