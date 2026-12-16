// Small drawing-set parts used on every page: tooltips, section marks, plates, title blocks and the revision log.
import { useId, type CSSProperties, type ReactNode } from 'react'
import { cardImage, type Img } from '../lib/images'
import type { Post } from '../lib/content'
import type { Video } from '../lib/videos'
import { formatDate } from '../lib/format'

/** A short description that shows on hover and on keyboard focus, read out by screen readers too. */
export function Tip({ text, children }: { text: string; children: (id: string) => ReactNode }) {
  const id = useId()
  return (
    <span className="has-tip">
      {children(id)}
      <span role="tooltip" id={id} className="tip">
        {text}
      </span>
    </span>
  )
}

/** A link with a tooltip. Marks itself as the current page when `current` is true. */
export function TipLink({ href, tip, current, className, children }: {
  href: string
  tip: string
  current?: boolean
  className?: string
  children: ReactNode
}) {
  return (
    <Tip text={tip}>
      {(id) => (
        <a href={href} className={className} aria-describedby={id} aria-current={current ? 'page' : undefined}>
          {children}
        </a>
      )}
    </Tip>
  )
}

/** Section heading with a numbered section mark, as on a drawing. */
export function SectionHead({ n, title, children }: { n: string; title: string; children?: ReactNode }) {
  return (
    <div className="sec">
      <span className="bubble" aria-hidden="true">
        <i>{n}</i>
      </span>
      <h2>{title}</h2>
      {children ? <div className="sec-end">{children}</div> : null}
    </div>
  )
}

/** Page title block: sheet number, title and a short line under it. */
/**
 * The sheet number, title and lede at the top of a page. A draft gets a status stamp, in the words ISO 7200
 * uses for a document's status. Drafts are only built while writing, so the stamp never reaches the live site.
 */
export function PageHead({ sheet, title, stamp, children }: { sheet: string; title: string; stamp?: boolean; children?: ReactNode }) {
  return (
    <header className="page-head">
      {stamp ? (
        <p className="stamp" role="note">
          <b>In preparation</b>
          <span>Not issued. Seen only while writing.</span>
        </p>
      ) : null}
      <span className="no">{sheet}</span>
      <h1>{title}</h1>
      {children ? <div className="lede">{children}</div> : null}
    </header>
  )
}

/**
 * A picture. An eager one is a sheet's big picture: its file's size goes in --w and --ar, so the CSS can give it its
 * width before the file arrives (width: auto would wait for the file, and the page would jump when it came).
 */
export function Picture({ img, eager, sizes }: { img: Img; eager?: boolean; sizes?: string }) {
  return (
    <img
      style={eager ? ({ '--w': `${String(img.width)}px`, '--ar': String(img.width / img.height) } as CSSProperties) : undefined}
      src={img.src}
      alt={img.alt}
      width={img.width}
      height={img.height}
      loading={eager ? 'eager' : 'lazy'}
      decoding={eager ? 'sync' : 'async'}
      fetchPriority={eager ? 'high' : undefined}
      sizes={sizes}
    />
  )
}

/**
 * The title block under a sheet's picture (board V-13, A): what it is, the file's size in pixels, and Full size, a
 * link to the file that src/client/fullview.ts opens over the page instead. It sits under the plate, so it never
 * covers the work.
 */
export function PlateTb({ img }: { img: Img }) {
  return (
    <div className="plate-tb">
      <span className="plate-k">Picture</span>
      <span className="plate-size">
        {img.width} × {img.height} px
      </span>
      <span className="plate-go">
        <a className="full-button" href={img.src} aria-label={`Full size: ${img.alt}`}>
          Full size
        </a>
      </span>
    </div>
  )
}

/**
 * A card: the picture on its mat, then a one-row title block. The title link covers the whole card. A card with a
 * video (Gil, 15 Dec 2026: "allow the preview to play looped video") keeps its picture, which is what shows without
 * scripts, in print and with reduced motion; src/client/cardvideos.ts lays the silent loop over it while the card is on
 * screen, and adds a Pause button.
 */
export function Card({ img, sheet, title, href, end, status, mat = 'white', eager, extra, video }: {
  img: Img
  sheet: string
  title: string
  href: string
  end: string
  /** A short line under the title, such as "Published, Science 2025" (review, 12 Dec 2026). */
  status?: string
  mat?: 'white' | 'black'
  eager?: boolean
  extra?: ReactNode
  video?: Video
}) {
  return (
    <article className="card">
      <div className={`plate mat-${mat}${video ? ' has-loop' : ''}`}>
        <Picture img={cardImage(img)} eager={eager} />
        {video ? (
          // the address waits in data-src, so a card off screen fetches nothing; the picture under it says what it is
          <video className="card-video" data-src={video.src} width={video.width} height={video.height} muted loop playsInline preload="none" aria-hidden="true" tabIndex={-1} />
        ) : null}
      </div>
      <div className="tag">
        <span className="no">{sheet}</span>
        <a className="title stretch" href={href}>
          {title}
        </a>
        <span className="end">{end}</span>
        {status ? <span className="status">{status}</span> : null}
      </div>
      {extra ? <div className="card-extra">{extra}</div> : null}
    </article>
  )
}

/** The journal as a revision log: Rev, date, entry and topic. */
export function RevTable({ posts }: { posts: readonly Post[] }) {
  if (posts.length === 0) return <p className="empty">No entries yet.</p>
  return (
    <table className="rev">
      <thead>
        <tr>
          <th scope="col">Rev</th>
          <th scope="col">Date</th>
          <th scope="col">Entry</th>
          <th scope="col" className="k">Topic</th>
        </tr>
      </thead>
      <tbody>
        {posts.map((p) => (
          <tr key={p.slug}>
            <td className="no">{p.rev}</td>
            <td className="d">
              <time dateTime={p.date}>{formatDate(p.date)}</time>
            </td>
            <td>
              <a href={`/journal/${p.slug}/`}>{p.title}</a>
            </td>
            <td className="k">{p.topic}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

/** Raw HTML from a Markdown file the site owner wrote. */
export function Prose({ html }: { html: string }) {
  return <div className="prose" dangerouslySetInnerHTML={{ __html: html }} />
}
