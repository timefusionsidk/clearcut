import type { ReactNode } from 'react'

const HOME = 'https://timefusionsidk.com'

function Brand() {
  return (
    <a href={HOME} className="brand" aria-label="Timefusionsidk home">
      <svg viewBox="0 0 48 48" aria-hidden>
        <rect width="48" height="48" rx="13" />
        <path d="M20 10h8v10h9v7h-9v7q0 4 8 2v7q-16 4-16-9v-7h-7v-7h7z" />
      </svg>
      timefusionsidk
    </a>
  )
}

export function Header({ children }: { children?: ReactNode }) {
  return (
    <header>
      <Brand />
      <nav aria-label="Main">
        <a href={`${HOME}/tools`}>Free tools</a>
        <a className="ask" href={`${HOME}/contact`}>Say hello</a>
        {children}
      </nav>
    </header>
  )
}

const TOOLS = [
  ['AudioLift', 'Audio from video', 'https://audiolift.timefusionsidk.com', '#2348ef', '#fff'],
  ['ClipTurn', 'Quick video edits', 'https://clipturn.timefusionsidk.com', '#c4b1ff', '#1d0d52'],
  ['Tempo', 'Timer and stopwatch', 'https://tempo.timefusionsidk.com', '#ffb41f', '#3b1a00'],
  ['BodyMetric', 'BMI, explained', 'https://bodymetric.timefusionsidk.com', '#0b5a45', '#eafff0'],
  ['VectorMint', 'Image to SVG', 'https://vectormint-wheat.vercel.app', '#a5f0cf', '#04352a'],
]

export function Footer() {
  return (
    <>
      <nav className="tools" aria-label="More free tools by Timefusionsidk">
        {TOOLS.map(([name, job, href, background, color]) => (
          <a key={name} href={href} style={{ background, color }}>
            <strong>{name}</strong>
            {job}
          </a>
        ))}
      </nav>
      <footer>
        <Brand />
        <p>Software, products, electronics, robotics and research.</p>
        <nav aria-label="Footer">
          <a href="/privacy">Privacy</a>
          <a href="/terms">Terms</a>
          <a href="/contact">Contact</a>
        </nav>
      </footer>
    </>
  )
}
