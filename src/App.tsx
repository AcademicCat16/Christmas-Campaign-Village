import { useEffect, useState } from 'react'
import { IS_DEMO } from './config.ts'
import { DemoBanner } from './components/Modal.tsx'
import { Home } from './pages/Home.tsx'
import { VillagePage } from './pages/VillagePage.tsx'
import { WinnersReveal } from './pages/WinnersReveal.tsx'
import { StudentGuide } from './pages/StudentGuide.tsx'
import { Instructor } from './pages/Instructor.tsx'
import { PreviewVillage, PreviewAwards } from './pages/Preview.tsx'

export type Route = { page: 'home' } | { page: 'village'; id: string } | { page: 'awards' } | { page: 'guide' } | { page: 'instructor' }
  | { page: 'preview'; id: string } | { page: 'previewAwards' }
const parse = (h: string): Route => {
  const pv = /^#\/preview\/village\/([a-z0-9-]+)/.exec(h)
  if (pv) return { page: 'preview', id: pv[1] }
  if (h.startsWith('#/preview/awards')) return { page: 'previewAwards' }
  const m = /^#\/village\/([a-z0-9-]+)/.exec(h)
  if (m) return { page: 'village', id: m[1] }
  if (h.startsWith('#/awards')) return { page: 'awards' }
  if (h.startsWith('#/guide')) return { page: 'guide' }
  if (h.startsWith('#/instructor')) return { page: 'instructor' }
  return { page: 'home' }
}
export const go = (hash: string) => { window.location.hash = hash }

export function App() {
  const [route, setRoute] = useState<Route>(() => parse(window.location.hash))
  useEffect(() => {
    const on = () => { setRoute(parse(window.location.hash)); window.scrollTo(0, 0) }
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  useEffect(() => {
    const t = { home: '', village: 'Village', awards: 'Winners Reveal', guide: 'Student Guide', instructor: 'Instructor', preview: 'Instructor Preview', previewAwards: 'Instructor Preview' }[route.page]
    document.title = t ? `${t} · Christmas Campaign Village` : 'Christmas Campaign Village'
  }, [route])
  return (
    <div className={`app page-${route.page}`}>
      <a className="skip-link" href="#main">Skip to content</a>
      {IS_DEMO && <DemoBanner />}
      <main id="main">
        {route.page === 'home' && <Home />}
        {route.page === 'village' && <VillagePage key={route.id} sessionId={route.id} />}
        {route.page === 'awards' && <WinnersReveal />}
        {route.page === 'guide' && <StudentGuide />}
        {route.page === 'instructor' && <Instructor />}
        {route.page === 'preview' && <PreviewVillage key={route.id} sessionId={route.id} />}
        {route.page === 'previewAwards' && <PreviewAwards />}
      </main>
    </div>
  )
}
