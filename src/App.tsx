import { AdSlot } from './components/AdSlot'
import { ContactPage, LegalPage } from './components/Legal'
import { Footer } from './components/Shell'
import { Story } from './components/Story'
import { Studio } from './components/Studio'

export default function App() {
  const path = window.location.pathname.replace(/\/$/, '')
  if (path === '/privacy' || path === '/terms') return <LegalPage doc={path.slice(1) as 'privacy' | 'terms'} />
  if (path === '/contact') return <ContactPage />

  return (
    <>
      <main>
        <Studio />
        <Story />
        <AdSlot />
      </main>
      <Footer />
    </>
  )
}
