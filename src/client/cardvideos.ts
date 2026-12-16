// Plays the silent loop on a card (Gil, 15 Dec 2026: "allow the preview to play looped video"). The card's picture
// stays under it and is what shows without scripts, in print, with reduced motion and with Save-Data. A loop loads
// only once its card comes on screen, plays while at least half of it is in view, and stops when it scrolls away. It
// fades in once it really plays, so the card never flashes empty. Pause, in the plate's corner, holds every card loop
// on the page (WCAG 2.2.2 asks for a way to stop motion that starts by itself and lasts over 5 seconds), and a
// visitor's Pause is kept for their next pages.
import { videoPlan } from '../lib/videobar'

const KEY = 'gil-card-loops' // prefixed: Gil's other apps share this origin's storage

export function setUpCardVideos(): void {
  const videos = [...document.querySelectorAll<HTMLVideoElement>('video.card-video[data-src]')]
  if (!videos.length) return
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection
  const plan = videoPlan({ saveData: Boolean(connection?.saveData), reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches })
  if (!plan.autoplay) return
  let held = false
  try {
    held = localStorage.getItem(KEY) === 'paused'
  } catch {
    // storage blocked: loops play
  }
  const seen = new Set<HTMLVideoElement>()
  const buttons: HTMLButtonElement[] = []

  const label = () => {
    for (const b of buttons) {
      b.textContent = held ? 'Play' : 'Pause'
      b.setAttribute('aria-label', held ? 'Play the card videos' : 'Pause the card videos')
    }
  }
  const play = (v: HTMLVideoElement) => {
    if (held) return
    if (!v.src) v.src = v.dataset.src ?? ''
    v.muted = true
    v.play().catch(() => {
      // blocked, as in iOS Low Power Mode: the picture stays
    })
  }

  for (const v of videos) {
    const plate = v.parentElement!
    v.addEventListener('playing', () => plate.classList.add('is-playing'))
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'loop-toggle'
    plate.append(button)
    buttons.push(button)
    button.addEventListener('click', () => {
      held = !held
      try {
        localStorage.setItem(KEY, held ? 'paused' : 'playing')
      } catch {
        // storage blocked: it holds for this page only
      }
      label()
      for (const w of videos) {
        if (held) w.pause()
        else if (seen.has(w)) play(w)
      }
    })
  }
  label()

  const watch = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        const v = e.target as HTMLVideoElement
        if (e.isIntersecting) {
          seen.add(v)
          play(v)
        } else {
          seen.delete(v)
          v.pause()
        }
      }
    },
    { threshold: 0.5 },
  )
  for (const v of videos) watch.observe(v)
}
