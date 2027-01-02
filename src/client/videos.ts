// Plays the silent videos under a sheet's picture (video board V-3, option B). Each one plays by itself on a loop
// while it is on screen and stops when it scrolls away; Pause holds it (WCAG 2.2.2 asks for a way to stop motion
// that starts by itself and lasts over 5 seconds). The time bar's red playhead follows the video, and a click, a
// drag or the arrow keys on the bar hold the video at that moment. With reduced motion a video waits for Play; with
// Save-Data it loads only after a button that gives its size. Without this script the browser's own controls show.
import { megabytes } from '../viewer/drawing'
import { gaveUp, holdAt, secondsLine, stepTime, timeAt, videoPlan } from '../lib/videobar'

type Plan = ReturnType<typeof videoPlan>

function wire(fig: HTMLElement, plan: Plan) {
  const video = fig.querySelector('video')
  const toggle = fig.querySelector<HTMLButtonElement>('.video-toggle')
  const controls = fig.querySelector<HTMLElement>('.video-controls')
  const time = fig.querySelector<HTMLElement>('.video-time')
  const bar = fig.querySelector<HTMLElement>('.video-bar')
  const load = fig.querySelector<HTMLButtonElement>('.video-load')
  if (!video || !toggle || !controls || !time || !bar) return
  const seconds = Number(fig.dataset.seconds) || 1
  video.muted = true
  video.defaultMuted = true
  video.controls = false
  controls.hidden = false
  time.hidden = false

  let wanted = plan.autoplay // whether the visitor wants it playing; scrolling away pauses it without changing this
  let frame = 0

  const show = (t: number) => bar.style.setProperty('--t', String(Math.min(t / seconds, 1)))
  const tell = () => {
    bar.setAttribute('aria-valuenow', video.currentTime.toFixed(1))
    bar.setAttribute('aria-valuetext', secondsLine(video.currentTime))
  }
  const label = () => {
    toggle.textContent = video.paused ? 'Play' : 'Pause'
  }
  const tick = () => {
    show(video.currentTime)
    frame = video.paused ? 0 : requestAnimationFrame(tick)
  }
  const play = () => {
    if (load) load.hidden = true
    if (video.error) video.load() // the file didn't arrive the last time: ask for it again
    video.play().catch((e: unknown) => {
      // blocked, as in iOS Low Power Mode, or no file: the poster stays, and Play still works. Scrolling away before
      // it has started breaks off the same promise, and that video still plays when it comes back (QA, 2 Jan 2027)
      if (!gaveUp(e)) return
      wanted = false
      video.pause() // Safari counts a video with no file as playing
      label()
    })
  }
  const hold = (t: number) => {
    wanted = false
    video.pause()
    video.currentTime = holdAt(t, seconds)
    show(t)
    tell()
  }

  video.addEventListener('play', () => {
    label()
    if (!frame) frame = requestAnimationFrame(tick)
  })
  video.addEventListener('pause', () => {
    label()
    show(video.currentTime)
    tell()
  })
  const length = fig.querySelector<HTMLElement>('.video-len')
  const loop = length?.textContent ?? ''
  if (length) {
    video.addEventListener('error', () => { length.textContent = 'didn’t load' })
    video.addEventListener('loadedmetadata', () => { length.textContent = loop })
  }
  // requestAnimationFrame stops in a hidden tab or pane; the video's own clock still moves the playhead
  video.addEventListener('timeupdate', () => show(video.currentTime))

  toggle.addEventListener('click', () => {
    if (video.paused) {
      wanted = true
      play()
    } else {
      wanted = false
      video.pause()
    }
  })

  const at = (e: PointerEvent) => {
    const box = bar.getBoundingClientRect()
    const pad = parseFloat(getComputedStyle(bar).paddingLeft) || 0
    return timeAt((e.clientX - box.left - pad) / Math.max(box.width - 2 * pad, 1), seconds)
  }
  bar.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return
    bar.setPointerCapture(e.pointerId)
    hold(at(e))
  })
  bar.addEventListener('pointermove', (e) => {
    if (bar.hasPointerCapture(e.pointerId)) hold(at(e))
  })
  bar.addEventListener('keydown', (e) => {
    const t = stepTime(video.currentTime, e.key, seconds, e.shiftKey)
    if (t === undefined) return
    e.preventDefault()
    hold(t)
  })

  if (plan.load === 'button' && load) {
    load.textContent = `Play video, ${megabytes(Number(fig.dataset.bytes))}`
    load.hidden = false
    load.addEventListener('click', () => {
      wanted = true
      play()
    })
  } else {
    // start fetching a little before it shows, so it plays as soon as it is on screen
    const near = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return
      near.disconnect()
      video.preload = 'auto'
    }, { rootMargin: '200px' })
    near.observe(fig)
  }

  new IntersectionObserver((entries) => {
    const onScreen = entries.some((e) => e.isIntersecting)
    if (onScreen && wanted && video.paused) play()
    else if (!onScreen && !video.paused) video.pause()
  }, { threshold: 0.25 }).observe(video)
  label()
}

export function setUpVideos() {
  const figures = document.querySelectorAll<HTMLElement>('figure[data-video]')
  if (!figures.length) return
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection
  const plan = videoPlan({
    saveData: connection?.saveData === true,
    reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
  })
  for (const fig of figures) wire(fig, plan)
}
