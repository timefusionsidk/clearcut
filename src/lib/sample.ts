import { blank, loadImage } from './compose'
import { traceOutline } from './outline'
import type { Work } from './types'

const W = 1200
const H = 1000
const svg = (body: string) =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 600 500">${body}</svg>`)}`

/** A desert snapshot, busy enough to be worth cutting. */
const SCENE = `
<path fill="#ffc21f" d="M0 0h600v500H0z"/><path fill="#ffd55c" d="M0 0h600v170q-150 34-300 6T0 196z"/>
<circle cx="478" cy="112" r="62" fill="#fff3c4"/><circle cx="478" cy="112" r="45" fill="#ff5c39"/>
<path fill="#fff6dc" d="M40 92q4-26 32-24 14-26 44-14 24-10 32 14 30-4 30 24zM344 52q4-18 24-16 12-18 32-8 22-4 24 24z"/>
<path fill="#e2447a" d="M0 300l84-108 40 34 62-84 96 128 60-52 66 60 74-92 118 104v90H0z"/>
<path fill="#b81f5b" d="M124 226l62-84 96 128-52-16-30 24-34-40-42 10zM408 278l74-92 118 104-60-10-34 22-44-34z"/>
<path fill="#ff8a3c" d="M0 330q120-52 260-16t340-20v206H0z"/><path fill="#f56a2a" d="M0 392q160-60 330-14t270-24v146H0z"/>
<path fill="#d94b1b" d="M0 458q210-52 600-6v48H0z"/>
<g fill="none" stroke="#1d6b4f" stroke-linecap="round" stroke-width="15"><path d="M74 382v-92M74 348H50v-24M74 334h24v-30"/><path d="M536 372v-70M536 346h20v-20M536 338h-20v-20" stroke-width="12"/></g>
<g fill="#8c2f10"><ellipse cx="136" cy="440" rx="26" ry="11"/><ellipse cx="500" cy="436" rx="34" ry="13"/><ellipse cx="540" cy="446" rx="18" ry="8"/></g>
<ellipse cx="308" cy="472" rx="132" ry="13" fill="#8c2f10" opacity=".55"/>`

const T = 'M20 10h8v10h9v7h-9v7q0 4 8 2v7q-16 4-16-9v-7h-7v-7h7z'

/** Our own "t", as a potted cactus on holiday. */
const CACTUS = `
<path fill="#fff0d2" d="M196 390h224l-24 82q-2 6-8 6H228q-6 0-8-6z"/><path fill="#e8c48f" d="M203 416h210l-3 12H206z"/>
<path fill="none" stroke="#c8164f" stroke-width="7" stroke-linejoin="round" stroke-linecap="round" d="M230 456l13-13 13 13 13-13 13 13 13-13 13 13 13-13 13 13 13-13 13 13 13-13 13 13"/>
<g transform="translate(84 -12) scale(9)" stroke-linejoin="round" stroke-linecap="round">
<path d="${T}" fill="#0a7a50" stroke="#0a7a50" stroke-width="3.6"/><path d="${T}" fill="#17a868" stroke="#17a868" stroke-width="1.8" transform="translate(-.4 -.3)"/>
<path d="M22.3 12v7M25.6 12v7M22.3 29.500v6M25.6 29.500v6q.6 3.8 5 4.2" fill="none" stroke="#0a7a50" stroke-width=".55" opacity=".8"/>
<path d="M20 14l-1.3-.6M20 17l-1.3.5M28 13l1.3-.6M28 16.500l1.3.5M15 20l-.4-1.300M34 20l.4-1.300M14 26.500l-.8 1M35 26.500l.8 1M20 31l-1.3-.5M20 35l-1.3.5M28 31l1.3-.5M24 14.500l.6-.9M24 33.500l.6-.9M32 40.500l.6-1" stroke="#fff6dc" stroke-width=".5" fill="none"/>
<g fill="#ff4f8b"><circle cx="22.1" cy="8.2" r="1.7"/><circle cx="25.9" cy="8.2" r="1.7"/><circle cx="24" cy="6.6" r="1.8"/><circle cx="22.7" cy="10" r="1.6"/><circle cx="25.3" cy="10" r="1.6"/></g><circle cx="24" cy="8.5" r="1.250" fill="#ffd22e"/>
<g fill="#210313" stroke="#210313" stroke-width=".7"><path d="M17 21.600h15"/><path d="M17.6 21.600h5.500v1.500a2.750 2.750 0 0 1-5.5 0zM25.9 21.600h5.500v1.500a2.750 2.750 0 0 1-5.5 0z"/></g><path d="M18.9 22.200h1.500l-1.3 1.700zM27.2 22.200h1.500l-1.3 1.700z" fill="#fff"/>
<path d="M22.6 28.200q1.9 1.5 3.8 0" fill="none" stroke="#210313" stroke-width=".7"/></g>
<rect x="184" y="378" width="248" height="40" rx="8" fill="#fffaf0"/>`

export async function sampleWork(key: number): Promise<Work> {
  const [scene, cactus] = await Promise.all([loadImage(svg(SCENE)), loadImage(svg(CACTUS))])
  const original = blank(W, H)
  original.ctx.drawImage(scene, 0, 0, W, H)
  original.ctx.drawImage(cactus, 0, 0, W, H)
  const cutout = blank(W, H)
  cutout.ctx.drawImage(cactus, 0, 0, W, H)
  const traced = traceOutline(cutout.canvas)
  return { key, sample: true, name: 'cactus.png', original: original.canvas, cut: traced && { cutout: cutout.canvas, ...traced } }
}
