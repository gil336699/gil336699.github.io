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
  { key: 'work', href: '/work/', label: 'Work', tip: 'Medical illustration, design, fun projects and studio art' },
  { key: 'tools', href: '/tools/', label: 'Tools', tip: 'Free browser apps I built' },
  { key: 'journal', href: '/journal/', label: 'Journal', tip: 'Notes on what I am making' },
  { key: 'about', href: '/about/', label: 'About', tip: 'Who I am and how I work' },
  { key: 'contact', href: '/contact/', label: 'Contact', tip: 'How to reach me' },
]

/** An address that breaks after its @ where it must break at all: a narrow phone's footer cut it at "jh.e / du". */
function Email({ address }: { address: string }) {
  const [name, host] = address.split('@')
  return <>{name}@<wbr />{host}</>
}

export function Layout({ site, sheet, plan = sheet, sheetTitle, pageTitle, address, nav, revised, children }: {
  site: Site
  sheet: string
  /** The sheet whose garden the key plan marks, when it isn't this one: a moved sheet's old address marks where it went. */
  plan?: string
  sheetTitle: string
  /** The page's own title and full address, for the printed title block. */
  pageTitle: string
  address: string
  nav: NavKey
  revised?: string
  children: ReactNode
}) {
  const revisedText = revised ? formatDate(revised) : 'Not yet'
  // the home page's title is the site's name, so its strip shows the sheet's own name (Index) instead
  const stripTitle = pageTitle === site.name ? sheetTitle : pageTitle
  return (
    <>
      <a className="skip" href="#main">
        Skip to content
      </a>
      <div className="sheet" data-sheet id="top">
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
          {/* The pinned title strip: once the header has scrolled away, src/client/main.ts shows it at the top of the
              window, so every point of a long sheet says which sheet it is and where it sits in the key plan. Its
              holder has no height, so showing it moves nothing. */}
          <div className="tb-pin">
            <nav className="tb-strip" aria-label="Pinned title strip" data-strip>
              <TipLink href="#top" tip="Back to the top of this sheet" className="ts-sheet">
                <span className="ts-in">
                  <span className="ts-label">Sheet</span>
                  <span className="ts-num">{sheet}</span>
                  <span className="ts-title">{stripTitle}</span>
                </span>
              </TipLink>
              <TipLink href="#key-plan" tip="The full key plan, at the foot of this sheet" className="ts-plan">
                <span className="vh">Full key plan</span>
                <KeyPlan sheet={plan} copy="kps" letters={false} />
              </TipLink>
              <span className="ts-nav">
                {NAV.map((n) => (
                  <TipLink key={n.key} href={n.href} tip={n.tip} current={n.key === nav}>
                    {n.label}
                  </TipLink>
                ))}
              </span>
            </nav>
          </div>
          <main id="main" className="wrap">
            {children}
          </main>
          {/* The corner key plan: on wide screens, while the strip shows and until the foot of the sheet comes into
              view, src/client/main.ts fills this with a copy of the footer's plan in the window's bottom-right
              corner, at the footer's size. Its holder has no height and sticks to the bottom of the window, so the
              plan lines up with the frame. The Tab key and screen readers skip it: they meet the plan in the footer. */}
          <div className="tb-dock" aria-hidden="true">
            <div className="kp-corner" data-corner />
          </div>
          <footer className="tb-foot">
            <div>
              <span className="label">Drawn by</span>
              <span className="big">{site.name}</span>
            </div>
            <div>
              <span className="label">Contact</span>
              {site.email ? <a href={`mailto:${site.email}`}><Email address={site.email} /></a> : <a href="/contact/">Contact page</a>}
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
            <div className="tb-num" id="key-plan" style={{ '--pw': String(VIEW.w) } as CSSProperties}>
              <span className="label">Sheet</span>
              <span className="mono">{sheet}</span>
              <KeyPlan sheet={plan} interactive />
            </div>
          </footer>
        </div>
      </div>
      <IsoSheet name={site.name} title={pageTitle} sheet={sheet} revised={revisedText} address={address} />
    </>
  )
}
