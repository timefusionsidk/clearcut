// Every sound is made in the browser. Nothing plays before the visitor's first
// click, tap or key, and the button in the header mutes it all.
let ctx: AudioContext | null = null
let out: GainNode
let hiss: AudioBuffer
let muted = false
try {
  muted = localStorage.getItem('sound') === 'off'
} catch {
  // Private windows may refuse storage; sound then starts on.
}

export const isMuted = () => muted
export function setMuted(value: boolean) {
  muted = value
  try {
    localStorage.setItem('sound', value ? 'off' : 'on')
  } catch {
    // Not remembered, but it still applies now.
  }
}

export function wake() {
  if (muted || typeof AudioContext === 'undefined') return
  if (!ctx) {
    ctx = new AudioContext()
    out = ctx.createGain()
    out.gain.value = 0.5
    out.connect(ctx.createDynamicsCompressor()).connect(ctx.destination)
    hiss = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
    const data = hiss.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  }
  if (ctx.state !== 'running') void ctx.resume()
}

function noise(at: number, dur: number, vol: number, freq: number, to: number, q = 1) {
  if (!ctx || muted || ctx.state !== 'running' || document.hidden) return
  const t = ctx.currentTime + at
  const source = ctx.createBufferSource()
  const filter = ctx.createBiquadFilter()
  const gain = ctx.createGain()
  source.buffer = hiss
  filter.type = 'bandpass'
  filter.Q.value = q
  filter.frequency.setValueAtTime(freq, t)
  filter.frequency.exponentialRampToValueAtTime(to, t + dur)
  gain.gain.setValueAtTime(0, t)
  gain.gain.linearRampToValueAtTime(vol, t + 0.005)
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  source.connect(filter).connect(gain).connect(out)
  source.start(t, Math.random() * 0.5)
  source.stop(t + dur + 0.02)
}

export const sounds = {
  snip() {
    noise(0, 0.07, 0.22, 2600, 5200, 2)
    noise(0.05, 0.03, 0.3, 6500, 4200, 5)
  },
  drop: () => noise(0, 0.6, 0.3, 1700, 260, 0.7),
  paper: () => noise(0, 0.26, 0.24, 700, 3000, 0.8),
}
