// Every page of the site, as a sheet in the set. Each takes the loaded content and returns its body.
import type { CSSProperties } from 'react'
import type { Content, Post, Tool, Work } from '../lib/content'
import { doiParts } from '../lib/doi'
import { formatDate } from '../lib/format'
import { SERIES, type Field } from '../lib/sheets'
import { PLATE, plateOf } from '../lib/images'
import { heightTable, RESERVE_SCRIPT } from '../lib/pack'
import type { Model } from '../lib/models'
import type { Video } from '../lib/videos'
import { secondsLine, timeBlocks } from '../lib/videobar'
import { LOOK_NAMES, firstLook, looksFor, VIEWS, VIEW_NAMES, megabytes, sizeLine } from '../viewer/drawing'
import { Card, PageHead, Picture, PlateTb, Prose, RevTable, SectionHead, Tip, TipLink } from '../components/parts'

const FIELD_NAME: Record<Field, string> = { medical: 'Medical', design: 'Design', fun: 'Fun', studio: 'Studio art' }
/** The series in the legend's order; the packed index lays its groups out in the same order. */
const LEGEND = ['medical', 'design', 'tools', 'fun', 'studio'] as const

export type Filter = 'all' | Field

const FILTERS: { key: Filter; label: string; href: string; tip: string }[] = [
  { key: 'all', label: 'All', href: '/work/', tip: 'Every sheet' },
  { key: 'medical', label: 'Medical', href: '/work/medical/', tip: 'Medical and scientific illustration, M-100' },
  { key: 'design', label: 'Design', href: '/work/design/', tip: 'Design work and systems, D-200' },
  { key: 'fun', label: 'Fun', href: '/work/fun/', tip: 'Prints, drawings, posters and videos, F-400' },
  { key: 'studio', label: 'Studio', href: '/work/studio/', tip: 'Drawings and paintings, S-500' },
]

function Filters({ on }: { on: Filter }) {
  return (
    <nav className="filters" aria-label="Filter work">
      {FILTERS.map((f) => (
        <TipLink key={f.key} href={f.href} tip={f.tip} current={f.key === on}>
          {f.label}
        </TipLink>
      ))}
    </nav>
  )
}

function WorkCard({ w, eager }: { w: Work; eager?: boolean }) {
  return (
    <Card img={w.card} video={w.cardVideo} sheet={w.sheet} title={w.title} href={`/work/${w.slug}/`} end={FIELD_NAME[w.field]} status={w.status} mat={w.mat} eager={eager} />
  )
}

function ToolCard({ t }: { t: Tool }) {
  return (
    <Card
      img={t.image}
      sheet={t.sheet}
      title={t.title}
      href={t.url}
      end={`v${t.version}`}
      extra={
        <>
          <p>{t.summary}</p>
          <TipLink href={t.repo} tip={`The code for ${t.title} on GitHub`} className="source">
            Source code
          </TipLink>
        </>
      }
    />
  )
}

export function HomePage({ c }: { c: Content }) {
  const lead = c.works.find((w) => w.lead) ?? c.works[0]
  // numbered ones first, in their order; sort is stable, so the rest keep sheet order (review, 12 Dec 2026)
  const featured = c.works.filter((w) => w.featured && w !== lead).sort((a, b) => (a.featuredOrder === b.featuredOrder ? 0 : a.featuredOrder < b.featuredOrder ? -1 : 1)).slice(0, 6)
  const tools = c.tools.filter((t) => t.featured).slice(0, 4)
  return (
    <>
      <section className="hero">
        <div className="hero-copy">
          <h1>{c.site.heroTitle}</h1>
          <p className="hero-text">{c.site.heroText}</p>
        </div>
        {lead ? (
          <figure className="hero-plate">
            <a href={`/work/${lead.slug}/`} className="plate-link">
              <div className={`plate mat-${lead.mat}`}>
                <Picture img={lead.image} eager />
              </div>
            </a>
            <figcaption className="tag">
              <span className="no">{lead.sheet}</span>
              {/* the title opens the sheet too, as a card's does (QA 14 Dec 2026) */}
              <a className="title" href={`/work/${lead.slug}/`}>
                {lead.title}
              </a>
              <span className="end">{FIELD_NAME[lead.field]}</span>
            </figcaption>
          </figure>
        ) : null}
      </section>

      <SectionHead n="01" title="Selected work">
        <TipLink href="/work/" tip="Every sheet in the set" className="more">
          All work, {c.works.length} sheets
        </TipLink>
      </SectionHead>
      <div className="cards three">
        {featured.map((w) => (
          <WorkCard key={w.slug} w={w} />
        ))}
      </div>

      <SectionHead n="02" title="Tools I built">
        <TipLink href="/tools/" tip="Every app, with links to the code" className="more">
          All tools, {c.tools.length} apps
        </TipLink>
      </SectionHead>
      <div className="cards four">
        {tools.map((t) => (
          <Card key={t.slug} img={t.image} sheet={t.sheet} title={t.title} href={t.url} end={`v${t.version}`} />
        ))}
      </div>

      <SectionHead n="03" title="Journal">
        <TipLink href="/journal/" tip="Every journal entry" className="more">
          All entries
        </TipLink>
      </SectionHead>
      <RevTable posts={c.posts.slice(0, 3)} />
    </>
  )
}

/**
 * The packed work index (board V-15, Q1): every sheet as a round plate above the cards, packed by series by
 * src/client/pack.ts. It is a second way to the same sheets, for the pointer, so screen readers and the keyboard
 * skip it and use the cards. Without a script it stays hidden. Every published sheet is here, those of other
 * series hidden, so a filter link can slide the plates to where the next page draws them. Board V-18 (Gil's pick,
 * 10 Dec 2026) draws Voronoi in the paper between: links on the main index, fine cells on a series page.
 */
function PackIndex({ c, filter }: { c: Content; filter: Filter }) {
  // the frame's height at every width, so the page can hold its room before the plates are packed (src/lib/pack.ts)
  const items = c.works.filter((w) => filter === 'all' || w.field === filter).map((w) => ({ key: w.sheet, group: SERIES[w.field].letter }))
  const heights = heightTable(items, LEGEND.map((s) => SERIES[s].letter))
  return (
    <>
      <div className="pack" data-pack data-art={filter === 'all' ? 'links' : 'cells'} hidden aria-hidden="true" data-heights={JSON.stringify(heights)}>
        {c.works.map((w) => (
          <a
            key={w.slug}
            className={`pack-plate mat-${w.mat}`}
            href={`/work/${w.slug}/`}
            tabIndex={-1}
            data-group={SERIES[w.field].letter}
            data-no={w.sheet}
            data-title={w.title}
            data-field={FIELD_NAME[w.field]}
            data-key={w.field}
            hidden={filter !== 'all' && w.field !== filter}
          >
            {/* the address waits in data-src for src/client/pack.ts: without scripts, browsers load even lazy pictures */}
            <img data-src={plateOf(w.card.src)} alt="" width={PLATE.size} height={PLATE.size} loading="lazy" decoding="async" />
          </a>
        ))}
      </div>
      <script dangerouslySetInnerHTML={{ __html: RESERVE_SCRIPT }} />
    </>
  )
}

export function WorkIndexPage({ c, filter }: { c: Content; filter: Filter }) {
  const shown = filter === 'all' ? c.works : c.works.filter((w) => w.field === filter)
  return (
    <>
      <PageHead sheet={filter === 'all' ? 'A-100' : `${SERIES[filter].letter}-${String(SERIES[filter].base)}`} title="Work">
        <p>Each piece is one sheet. The letter tells you the series, and the number its place in it.</p>
      </PageHead>
      <SectionHead n="01" title={filter === 'all' ? 'Sheet index' : SERIES[filter].name}>
        <Filters on={filter} />
      </SectionHead>
      <dl className="legend" aria-label="Sheet series">
        {LEGEND.map((s) => (
          <div key={s}>
            <dt className="mono">
              {SERIES[s].letter}-{SERIES[s].base}
            </dt>
            <dd>{s === 'tools' ? <a href="/tools/">{SERIES[s].name}</a> : SERIES[s].name}</dd>
          </div>
        ))}
      </dl>
      {shown.length > 1 ? <PackIndex c={c} filter={filter} /> : null}
      {shown.length > 0 ? (
        <div className="cards three">
          {shown.map((w, i) => (
            <WorkCard key={w.slug} w={w} eager={i < 3} />
          ))}
        </div>
      ) : (
        <p className="empty">No sheets in this series yet.</p>
      )}
    </>
  )
}

function Pager({ prev, next }: { prev?: { href: string; label: string }; next?: { href: string; label: string } }) {
  return (
    <nav className="pager" aria-label="More sheets">
      {prev ? (
        <a href={prev.href} rel="prev">
          <span className="label">Previous</span>
          {prev.label}
        </a>
      ) : (
        <span />
      )}
      {next ? (
        <a href={next.href} rel="next" className="next">
          <span className="label">Next</span>
          {next.label}
        </a>
      ) : null}
    </nav>
  )
}

/**
 * The 3D model under a sheet's picture: a drawing frame with its title block. Without a script it says so; the
 * script in src/client/main.ts loads the viewer as the frame scrolls into view and shows the view buttons.
 */
function ModelPlate({ model, title }: { model: Model; title: string }) {
  return (
    <figure
      className="model"
      data-model={model.src}
      data-size={model.sizeMm.join(' ')}
      data-bytes={model.bytes}
      data-title={title}
    >
      <div className="model-stage">
        <p className="model-note">The 3D model needs JavaScript to show.</p>
        <button type="button" className="model-load" hidden>
          View in 3D, {megabytes(model.bytes)}
        </button>
        <svg className="model-marks" aria-hidden="true" />
      </div>
      <figcaption className="model-tb">
        <span className="model-k">3D model</span>
        <span className="model-size">{sizeLine(model.sizeMm)}</span>
        <span className="model-controls" hidden>
          <span className="seg" role="group" aria-label="Look">
            {looksFor(model.colours).map((l) => (
              <button key={l} type="button" data-look={l} aria-pressed={l === firstLook(model.colours)}>
                {LOOK_NAMES[l]}
              </button>
            ))}
          </span>
          {/* the views and Pause wrap as one, so Pause never sits alone on a row (QA, 11 Dec 2026) */}
          <span className="model-pair">
            <span className="seg" role="group" aria-label="Drawing view">
              {VIEWS.map((v) => (
                <button key={v} type="button" data-view={v} aria-pressed={v === 'axo'} aria-label={v === 'axo' ? `Axo, ${VIEW_NAMES[v].toLowerCase()}` : undefined}>
                  {v === 'axo' ? (
                    <>
                      Axo<span className="model-long">nometric</span>
                    </>
                  ) : (
                    VIEW_NAMES[v]
                  )}
                </button>
              ))}
            </span>
            <button type="button" className="model-turn">
              Pause
            </button>
          </span>
          {/* a layered model is peeled a layer at a time, outside first (board V-11, A) */}
          {model.layers.length > 1 && (
            <span className="seg model-layers" role="group" aria-label="Layer">
              {model.layers.map((name, i) => (
                <button key={name} type="button" data-layer={i} aria-pressed={i === 0}>
                  {name}
                </button>
              ))}
            </span>
          )}
        </span>
      </figcaption>
    </figure>
  )
}

/**
 * A silent looping video under a sheet's picture (video board V-3, option B): the poster frame, then a title block
 * with Pause and a time bar drawn like the block scale bar. Without a script the video has the browser's own
 * controls; the script in src/client/videos.ts swaps them for these, plays the video while it is on screen, and
 * waits for Play with reduced motion or Save-Data on.
 */
function VideoPlate({ v, id }: { v: Video; id: string }) {
  return (
    <figure className="video" data-video={v.src} data-bytes={v.bytes} data-seconds={v.seconds}>
      <div className="video-stage" style={{ aspectRatio: `${String(v.width)} / ${String(v.height)}` }}>
        <video
          src={v.src}
          poster={v.poster.src}
          width={v.width}
          height={v.height}
          muted
          loop
          playsInline
          controls
          preload="none"
          aria-label={v.title}
          aria-describedby={`${id}-d`}
        />
        <button type="button" className="video-load" hidden>
          Play video, {megabytes(v.bytes)}
        </button>
      </div>
      <p className="vh" id={`${id}-d`}>
        {v.poster.alt}
      </p>
      <figcaption className="video-tb">
        <span className="video-row">
          <span className="video-k">Video</span>
          <span className="video-title">{v.title}</span>
          <span className="video-len">{secondsLine(v.seconds)} loop</span>
          <span className="video-controls" hidden>
            <button type="button" className="video-toggle">
              Play
            </button>
          </span>
        </span>
        <span className="video-time" hidden>
          <span className="video-end">0</span>
          <span
            className="video-bar"
            role="slider"
            tabIndex={0}
            aria-label={`${v.title}, time`}
            aria-valuemin={0}
            aria-valuemax={Number(v.seconds.toFixed(1))}
            aria-valuenow={0}
            aria-valuetext={secondsLine(0)}
          >
            <svg viewBox={`0 0 ${String(v.seconds)} 1`} preserveAspectRatio="none" aria-hidden="true">
              {timeBlocks(v.seconds).map((b) => (
                <rect key={b.at} x={b.at} y={0} width={b.width} height={1} className={b.filled ? 'on' : 'off'} />
              ))}
            </svg>
            <i className="video-head" />
          </span>
          <span className="video-end">{secondsLine(v.seconds)}</span>
        </span>
      </figcaption>
    </figure>
  )
}

export function WorkPage({ c, w }: { c: Content; w: Work }) {
  const i = c.works.indexOf(w)
  const prev = c.works[i - 1]
  const next = c.works[i + 1]
  const rows: [string, string][] = [
    ['Sheet', w.sheet],
    ['Field', SERIES[w.field].name],
    ['Kind', w.kind],
  ]
  if (w.year) rows.push(['Year', w.year])
  if (w.credit) rows.push(['Credit', w.credit])
  const inRow = Boolean(w.model && (w.topVideo || w.videos.length > 0 || w.row))
  const rowCount = (w.topVideo || w.row ? 1 : 0) + 1 + w.videos.length
  return (
    <article className="sheet-view">
      <PageHead sheet={w.sheet} title={w.title} stamp={w.draft}>
        <p>{w.summary}</p>
      </PageHead>
      {w.model && inRow ? (
        // a sheet with a 3D model and videos, or marked "row: true", shows them in one row, the top video or the
        // picture first and the model next; the picture stays for print, where neither a video nor the model can play
        <>
          <div className={`media-row n${String(rowCount)}`}>
            {w.topVideo ? (
              <VideoPlate v={w.topVideo} id={`${w.slug}-v0`} />
            ) : (
              w.row && (
                // the picture's own shape on a phone; beside the model it runs the model's full height
                <figure className="picture" style={{ '--ratio': `${String(w.image.width)} / ${String(w.image.height)}` } as CSSProperties}>
                  <div className={`plate mat-${w.mat}`}>
                    <Picture img={w.image} eager />
                  </div>
                  <PlateTb img={w.image} />
                </figure>
              )
            )}
            <ModelPlate model={w.model} title={w.title} />
            {w.videos.map((v, i) => (
              <VideoPlate key={v.src} v={v} id={`${w.slug}-v${String(i + 1)}`} />
            ))}
          </div>
          <figure className="big-plate print-only">
            <div className={`plate mat-${w.mat}`}>
              <Picture img={w.image} />
            </div>
          </figure>
        </>
      ) : w.topVideo ? (
        // the video plays where the picture would be; the picture stays for print, where a video can't play
        <figure className="big-plate has-video">
          {/* as tall as a big picture may be (78vh), never wider than the sheet */}
          <div className="top-video" style={{ maxWidth: `min(100%, calc(78vh * ${String(w.topVideo.width / w.topVideo.height)}))` }}>
            <VideoPlate v={w.topVideo} id={`${w.slug}-v0`} />
          </div>
          <div className={`plate mat-${w.mat} print-plate`}>
            <Picture img={w.image} />
          </div>
        </figure>
      ) : (
        <figure className="big-plate">
          <div className={`plate mat-${w.mat}`}>
            <Picture img={w.image} eager />
          </div>
          <PlateTb img={w.image} />
        </figure>
      )}
      {w.model && !inRow && <ModelPlate model={w.model} title={w.title} />}
      {w.videos.length > 0 && !inRow && (
        <div className={`videos n${String(w.videos.length)}`}>
          {w.videos.map((v, i) => (
            <VideoPlate key={v.src} v={v} id={`${w.slug}-v${String(i + 1)}`} />
          ))}
        </div>
      )}
      <div className="sheet-body">
        <dl className="tblock">
          {rows.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{doiParts(v).map((p) => (p.href ? <a key={p.text} className="doi" href={p.href}>{p.text}</a> : p.text))}</dd>
            </div>
          ))}
        </dl>
        <Prose html={w.html} />
      </div>
      <Pager
        prev={prev ? { href: `/work/${prev.slug}/`, label: `${prev.sheet} ${prev.title}` } : undefined}
        next={next ? { href: `/work/${next.slug}/`, label: `${next.sheet} ${next.title}` } : undefined}
      />
    </article>
  )
}

export function ToolsPage({ c }: { c: Content }) {
  return (
    <>
      <PageHead sheet="T-300" title="Tools">
        <p>Free apps I built for my own work. They run in the browser, and your files stay on your computer.</p>
      </PageHead>
      <div className="cards three tools">
        {c.tools.map((t) => (
          <ToolCard key={t.slug} t={t} />
        ))}
      </div>
    </>
  )
}

export function JournalPage({ c }: { c: Content }) {
  return (
    <>
      <PageHead sheet="R" title="Journal">
        <p>Notes on what I am drawing, building and printing. Each entry is a revision, newest first.</p>
      </PageHead>
      <RevTable posts={c.posts} />
    </>
  )
}

export function PostPage({ c, p }: { c: Content; p: Post }) {
  const i = c.posts.indexOf(p)
  const newer = c.posts[i - 1]
  const older = c.posts[i + 1]
  return (
    <article className="post">
      <PageHead sheet={p.rev} title={p.title} stamp={p.draft}>
        <p>{p.summary}</p>
      </PageHead>
      <dl className="tblock inline">
        <div>
          <dt>Rev</dt>
          <dd>{p.rev}</dd>
        </div>
        <div>
          <dt>Date</dt>
          <dd>
            <time dateTime={p.date}>{formatDate(p.date)}</time>
          </dd>
        </div>
        <div>
          <dt>Topic</dt>
          <dd>{p.topic}</dd>
        </div>
      </dl>
      {p.cover ? (
        <figure className="big-plate">
          <div className="plate mat-white">
            <Picture img={p.cover} eager />
          </div>
          <PlateTb img={p.cover} />
        </figure>
      ) : null}
      <Prose html={p.html} />
      <Pager
        prev={older ? { href: `/journal/${older.slug}/`, label: `${older.rev} ${older.title}` } : undefined}
        next={newer ? { href: `/journal/${newer.slug}/`, label: `${newer.rev} ${newer.title}` } : undefined}
      />
    </article>
  )
}

export function AboutPage({ c }: { c: Content }) {
  const page = c.pages.about
  const head = (
    <PageHead sheet={page.sheet} title={page.title}>
      {page.summary ? <p>{page.summary}</p> : null}
    </PageHead>
  )
  return (
    <>
      {page.portrait ? (
        <div className="about-head">
          {head}
          <figure className="portrait">
            <div className="portrait-pic">
              <img src={page.portrait.src} alt={page.portrait.alt} width={page.portrait.width} height={page.portrait.height} decoding="async" />
            </div>
            <figcaption className="plate-tb">
              <span className="plate-k">Portrait</span>
              <span>Gil Chen</span>
            </figcaption>
          </figure>
        </div>
      ) : (
        head
      )}
      <Prose html={page.html} />
    </>
  )
}

/** An address that may wrap only after a slash or before an @, never in the middle of a name or a number (QA, 12 Dec 2026). */
function breakable(text: string) {
  return text.split(/(?<=\/)|(?=@)/).flatMap((part, i) => (i ? [<wbr key={i} />, part] : [part]))
}

export function ContactPage({ c }: { c: Content }) {
  const page = c.pages.contact
  const rows = [...(c.site.email ? [{ label: 'Email', url: `mailto:${c.site.email}`, text: c.site.email }] : []),
    ...c.site.links.map((l) => ({ label: l.label, url: l.url, text: l.url.replace(/^https?:\/\//, '').replace(/\/$/, '') }))]
  return (
    <>
      <PageHead sheet={page.sheet} title={page.title}>
        {page.summary ? <p>{page.summary}</p> : null}
      </PageHead>
      <Prose html={page.html} />
      <table className="rev contact">
        <tbody>
          {rows.map((r) => (
            <tr key={r.url}>
              <th scope="row">{r.label}</th>
              <td>
                <Tip text={r.label === 'Email' ? 'Opens your email app' : `Opens my ${r.label} page`}>
                  {(id) => (
                    <a href={r.url} aria-describedby={id} rel="me">
                      {breakable(r.text)}
                    </a>
                  )}
                </Tip>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  )
}

/** An old address of a sheet that was merged into another: it says where the sheet went and sends the visitor there. */
export function MovedPage({ from, to }: { from: string; to: Work }) {
  return (
    <>
      <PageHead sheet={from} title={`${from} is now part of ${to.sheet}`}>
        <p>
          This sheet joined {to.sheet}, {to.title}.
        </p>
      </PageHead>
      <p className="prose">
        <a href={`/work/${to.slug}/`}>Go to {to.sheet}</a>
      </p>
    </>
  )
}

export function NotFoundPage() {
  return (
    <>
      <PageHead sheet="X-404" title="Sheet not found">
        <p>This page isn't in the set. It may have moved.</p>
      </PageHead>
      <p className="prose">
        <a href="/">Go to the index sheet</a>
      </p>
    </>
  )
}
