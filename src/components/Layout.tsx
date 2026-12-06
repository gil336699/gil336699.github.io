// The sheet every page sits on: zone marks round all four edges, a title-block header and a title-block footer.
// On paper the page prints inside a true-size ISO 5457 A3 frame instead.
import type { CSSProperties, ReactNode } from 'react'
import type { Site } from '../lib/content'
import { formatDate } from '../lib/format'
import { VIEW } from '../park/svg'
import { KeyPlan } from './keyplan'
import { Logo } from './logo'
import { TipLink } from './parts'
import { IsoSheet, ZoneScale, ZoneStrips } from './zones'

export type NavKey = 'work' | 'tools' | 'journal' | 'about' | 'contact' | 'none'

const NAV: { key: NavKey; href: string; label: string; tip: string }[] = [
  { key: 'work', href: '/work/', label: 'Work', tip: 'Medical illustration, design and fun projects' },
  { key: 'tools', href: '/tools/', label: 'Tools', tip: 'Free browser apps I built' },
  { key: 'journal', href: '/journal/', label: 'Journal', tip: 'Notes on what I am making' },
  { key: 'about', href: '/about/', label: 'About', tip: 'Who I am and how I work' },
  { key: 'contact', href: '/contact/', label: 'Contact', tip: 'How to reach me' },
]

export function Layout({ site, sheet, sheetTitle, pageTitle, address, nav, revised, children }: {
  site: Site
  sheet: string
  sheetTitle: string
  /** The page's own title and full address, for the printed title block. */
  pageTitle: string
  address: string
  nav: NavKey
  revised?: string
  children: ReactNode
}) {
  const revisedText = revised ? formatDate(revised) : 'Not yet'
  return (
    <>
      <a className="skip" href="#main">
        Skip to content
      </a>
      <div className="sheet" data-sheet>
        <ZoneStrips />
        <div className="frame">
          <header className="tb-head">
            <a className="brand" href="/">
              <Logo />
              <span className="brand-text">
                <b>{site.name}</b>
                <span className="tagline">{site.tagline}</span>
              </span>
            </a>
            <div className="tb-sheet">
              <span className="label">Sheet</span>
              <span className="mono">
                {sheet} {sheetTitle}
              </span>
            </div>
            <nav aria-label="Main">
              {NAV.map((n) => (
                <TipLink key={n.key} href={n.href} tip={n.tip} current={n.key === nav}>
                  {n.label}
                </TipLink>
              ))}
            </nav>
          </header>
          <main id="main" className="wrap">
            {children}
          </main>
          <footer className="tb-foot">
            <div>
              <span className="label">Drawn by</span>
              <span className="big">{site.name}</span>
            </div>
            <div>
              <span className="label">Contact</span>
              {site.email ? <a href={`mailto:${site.email}`}>{site.email}</a> : <a href="/contact/">Contact page</a>}
            </div>
            <div>
              <span className="label">Elsewhere</span>
              <span className="links">
                {site.links.map((l) => (
                  <a key={l.url} href={l.url} rel="me">
                    {l.label}
                  </a>
                ))}
              </span>
            </div>
            <div>
              <span className="label">Revised</span>
              <span className="mono">{revisedText}</span>
            </div>
            <div className="tb-zones">
              <ZoneScale />
            </div>
            {/* the plan's width in units, so site.css can keep the cell wide enough for the full-size plan */}
            <div className="tb-num" style={{ '--pw': String(VIEW.w) } as CSSProperties}>
              <span className="label">Sheet</span>
              <span className="mono">{sheet}</span>
              <KeyPlan sheet={sheet} interactive />
            </div>
          </footer>
        </div>
      </div>
      <IsoSheet name={site.name} title={pageTitle} sheet={sheet} revised={revisedText} address={address} />
    </>
  )
}
