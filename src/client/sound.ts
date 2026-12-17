// The page's voices (Gil's pick, 17 Dec 2026: an opt-in Sound switch). Fetched on the first press of Sound; the rules for
// which note plays when are in src/lib/sound.ts, and every moment arrives here as a SoundEvent.
// - Struck notes: a soft marimba bar (a sine and its fourth partial, which dies fast) or a brighter bell (a sine and an
//   inharmonic 2.76 partial). Plucks: a sawtooth through a closing low-pass. Clicks: a few ms of filtered noise, as a
//   mouse button. The shaker: grains of high noise.
// - Held voices, each told again and again while it plays and fading by itself once it isn't: the bowed string (two
//   sawtooths a few cents apart, gliding from line to line), the flock's chord (three triangles), the shark's bass (a
//   low sine with a little octave so laptops can play it) and the field's wind (band-passed noise).
// - Everything goes through one gentle compressor and a short room made from seeded noise, so it never gets loud and
//   an offline render (the reel's soundtrack) sounds the same as the page.
// - The same voices run on an OfflineAudioContext: makeVoices takes any context, and every call takes its time.
import { degreeAt, degreeHz, padChord, panAt, type SoundEvent } from '../lib/sound'
import { emit } from './soundhook'

export interface Voices {
  play(e: SoundEvent, when: number): void
  /** fade everything out over `s` seconds from `when`, and back in */
  hush(when: number, s?: number): void
  wake(when: number): void
}

/** A seeded pseudo-random stream, so the room and the noise are the same every time. */
function seeded(seed: number): () => number {
  let s = seed >>> 0
  return () => {
    s = (Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9) >>> 0
    s = Math.imul(s ^ (s >>> 13), 3266489917) >>> 0
    return ((s ^ (s >>> 16)) >>> 0) / 4294967296
  }
}

export function makeVoices(ctx: BaseAudioContext, out: AudioNode = ctx.destination, level = 0.7): Voices {
  const sr = ctx.sampleRate
  const master = ctx.createGain()
  master.gain.value = 0
  const comp = ctx.createDynamicsCompressor()
  comp.threshold.value = -20
  comp.knee.value = 12
  comp.ratio.value = 6
  comp.attack.value = 0.004
  comp.release.value = 0.25
  master.connect(comp)
  comp.connect(out)
  master.gain.setTargetAtTime(level, ctx.currentTime, 0.15)

  // a short room: 1.4 s of seeded noise dying away, a little brighter at the start
  const rand = seeded(42)
  const room = ctx.createBuffer(2, Math.round(sr * 1.4), sr)
  for (let c = 0; c < 2; c++) {
    const d = room.getChannelData(c)
    for (let i = 0; i < d.length; i++) d[i] = (rand() * 2 - 1) * Math.exp((-i / sr) * 4.2)
  }
  const verb = ctx.createConvolver()
  verb.buffer = room
  const wet = ctx.createGain()
  wet.gain.value = 0.18
  verb.connect(wet)
  wet.connect(master)
  const dry = ctx.createGain()
  dry.connect(master)
  const send = ctx.createGain()
  send.connect(verb)

  // white noise, seeded, for clicks, grains and wind
  const noise = ctx.createBuffer(1, sr, sr)
  {
    const d = noise.getChannelData(0)
    const r = seeded(7)
    for (let i = 0; i < d.length; i++) d[i] = r() * 2 - 1
  }

  function bus(node: AudioNode, pan: number, wetness = 1): StereoPannerNode {
    const p = ctx.createStereoPanner()
    p.pan.value = Math.max(-1, Math.min(1, pan))
    node.connect(p)
    p.connect(dry)
    if (wetness > 0) {
      const g = ctx.createGain()
      g.gain.value = wetness
      p.connect(g)
      g.connect(send)
    }
    return p
  }

  // at most this many struck voices at once, counted in the context's own time so an offline render counts the same;
  // clicks give way first
  let ends: number[] = []
  const MAX = 40
  function voice(when: number, dur: number, essential: boolean): boolean {
    ends = ends.filter((e) => e > when)
    if (ends.length >= MAX || (!essential && ends.length >= MAX * 0.75)) return false
    ends.push(when + dur)
    return true
  }

  function env(g: GainNode, when: number, peak: number, attack: number, decay: number) {
    g.gain.setValueAtTime(0, when)
    g.gain.linearRampToValueAtTime(peak, when + attack)
    g.gain.setTargetAtTime(0, when + attack, decay / 4)
  }

  function bell(f: number, pan: number, lvl: number, bright: boolean, when: number) {
    const dur = bright ? 2.2 : 1.4
    if (!voice(when, dur, true)) return
    const g = ctx.createGain()
    env(g, when, lvl * 0.32, 0.004, dur)
    const a = ctx.createOscillator()
    a.frequency.value = f
    a.connect(g)
    const b = ctx.createOscillator()
    b.frequency.value = f * (bright ? 2.76 : 4)
    const bg = ctx.createGain()
    env(bg, when, lvl * (bright ? 0.12 : 0.09), 0.002, bright ? 0.9 : 0.25)
    b.connect(bg)
    bg.connect(g)
    bus(g, pan)
    for (const o of [a, b]) { o.start(when); o.stop(when + dur) }
  }

  function pluck(f: number, pan: number, lvl: number, when: number) {
    const dur = 1.6
    if (!voice(when, dur, true)) return
    const o = ctx.createOscillator()
    o.type = 'sawtooth'
    o.frequency.value = f
    const lp = ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.Q.value = 2
    lp.frequency.setValueAtTime(Math.min(12000, f * 8 + 1500), when)
    lp.frequency.setTargetAtTime(f * 1.3, when, 0.08)
    const g = ctx.createGain()
    env(g, when, lvl * 0.28, 0.003, dur)
    o.connect(lp)
    lp.connect(g)
    bus(g, pan)
    o.start(when)
    o.stop(when + dur)
  }

  function burst(pan: number, lvl: number, when: number, hz: number, q: number, len: number, type: BiquadFilterType, essential: boolean) {
    if (!voice(when, len + 0.05, essential)) return
    const s = ctx.createBufferSource()
    s.buffer = noise
    const bp = ctx.createBiquadFilter()
    bp.type = type
    bp.frequency.value = hz
    bp.Q.value = q
    const g = ctx.createGain()
    env(g, when, lvl, 0.001, len)
    s.connect(bp)
    bp.connect(g)
    bus(g, pan, 0.3)
    s.start(when, (when * 7.31) % 0.9) // a different stretch of the noise each time, the same each run
    s.stop(when + len + 0.05)
  }

  /** the shark's bite: a low thump that drops in pitch, and the snap of jaws */
  function chomp(pan: number, lvl: number, when: number) {
    if (!voice(when, 0.3, true)) return
    const o = ctx.createOscillator()
    o.frequency.setValueAtTime(170, when)
    o.frequency.exponentialRampToValueAtTime(50, when + 0.12)
    const g = ctx.createGain()
    env(g, when, lvl * 0.55, 0.003, 0.22)
    o.connect(g)
    bus(g, pan)
    o.start(when)
    o.stop(when + 0.3)
    burst(pan, lvl * 0.5, when, 1100, 1.2, 0.025, 'bandpass', true)
  }

  // ---------- held voices ----------
  interface Held { gain: GainNode; pan: StereoPannerNode; set: (e: SoundEvent, when: number) => void }
  const held = new Map<string, Held>()
  const HOLD = 0.18 // s a held voice keeps its level after its last word
  function hold(h: Held, lvl: number, when: number, attack: number, release: number) {
    const g = h.gain.gain
    g.cancelScheduledValues(when)
    g.setTargetAtTime(lvl, when, attack)
    g.setTargetAtTime(0, when + HOLD, release)
  }
  function made(key: string, make: () => Held): Held {
    let h = held.get(key)
    if (!h) { h = make(); held.set(key, h) }
    return h
  }

  function bow(): Held {
    const gain = ctx.createGain()
    gain.gain.value = 0
    const lp = ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.value = 900
    lp.Q.value = 0.7
    const oscs = [-5, 5].map((cents) => {
      const o = ctx.createOscillator()
      o.type = 'sawtooth'
      o.detune.value = cents
      o.frequency.value = degreeHz(0)
      o.connect(lp)
      o.start()
      return o
    })
    lp.connect(gain)
    const pan = bus(gain, 0)
    const h: Held = {
      gain, pan,
      set(e, when) {
        if (e.k !== 'bow') return
        for (const o of oscs) o.frequency.setTargetAtTime(e.f, when, 0.04) // the glide from string to string
        lp.frequency.setTargetAtTime(500 + 2200 * e.level, when, 0.05)
        pan.pan.setTargetAtTime(e.pan, when, 0.05)
        hold(h, e.level * 0.11, when, 0.05, 0.25)
      },
    }
    return h
  }

  function pad(): Held {
    const gain = ctx.createGain()
    gain.gain.value = 0
    const lp = ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.value = 1400
    const oscs = [0, 1, 2].map(() => {
      const o = ctx.createOscillator()
      o.type = 'triangle'
      o.connect(lp)
      o.start()
      return o
    })
    lp.connect(gain)
    const pan = bus(gain, 0, 1.4)
    const h: Held = {
      gain, pan,
      set(e, when) {
        if (e.k !== 'pad') return
        const { degrees, cents } = padChord(e.inStep)
        degrees.forEach((d, k) => {
          const o = oscs[k]
          if (!o) return
          o.frequency.setTargetAtTime(degreeHz(d - 5), when, 0.12) // an octave under the bells
          o.detune.setTargetAtTime((k - 1) * cents, when, 0.12)
        })
        pan.pan.setTargetAtTime(e.pan, when, 0.2)
        hold(h, e.level * 0.07, when, 0.25, 0.6)
      },
    }
    return h
  }

  function bass(): Held {
    const gain = ctx.createGain()
    gain.gain.value = 0
    const a = ctx.createOscillator()
    a.frequency.value = degreeHz(-5) // D2
    const b = ctx.createOscillator()
    b.type = 'triangle'
    b.frequency.value = degreeHz(0) // its octave, which a laptop can play
    const bg = ctx.createGain()
    bg.gain.value = 0.35
    a.connect(gain)
    b.connect(bg)
    bg.connect(gain)
    a.start()
    b.start()
    const pan = bus(gain, 0, 0.2)
    const h: Held = {
      gain, pan,
      set(e, when) {
        if (e.k !== 'bass') return
        pan.pan.setTargetAtTime(e.pan, when, 0.2)
        hold(h, e.level * 0.22, when, 0.12, 0.5)
      },
    }
    return h
  }

  function wind(): Held {
    const gain = ctx.createGain()
    gain.gain.value = 0
    const s = ctx.createBufferSource()
    s.buffer = noise
    s.loop = true
    const bp = ctx.createBiquadFilter()
    bp.type = 'bandpass'
    bp.Q.value = 0.8
    bp.frequency.value = 500
    s.connect(bp)
    bp.connect(gain)
    s.start()
    const pan = bus(gain, 0, 0.6)
    const h: Held = {
      gain, pan,
      set(e, when) {
        if (e.k !== 'wind') return
        bp.frequency.setTargetAtTime(400 + 1400 * e.level, when, 0.2)
        hold(h, e.level * 0.06, when, 0.2, 0.8)
      },
    }
    return h
  }

  return {
    play(e, when) {
      const t = Math.max(when, ctx.currentTime)
      switch (e.k) {
        case 'bell': bell(e.f, e.pan, e.level, !!e.bright, t); break
        case 'pluck': pluck(e.f, e.pan, e.level, t); break
        case 'tick': burst(e.pan, e.level * 0.5, t, 3800, 1.4, 0.012, 'bandpass', false); break
        case 'shake': burst(e.pan, e.level * 0.4, t, 6500, 0.7, 0.03, 'highpass', false); break
        case 'chord': e.fs.forEach((f, k) => { bell(f, e.pan + (k / Math.max(1, e.fs.length - 1) - 0.5) * 0.8, e.level, k === e.fs.length - 1, t + k * 0.045) }); break
        case 'bow': made('bow', bow).set(e, t); break
        case 'pad': made('pad', pad).set(e, t); break
        case 'bass': made('bass', bass).set(e, t); break
        case 'wind': made('wind', wind).set(e, t); break
        case 'chomp': chomp(e.pan, e.level, t); break
      }
    },
    hush(when, s = 0.3) {
      master.gain.cancelScheduledValues(when)
      master.gain.setTargetAtTime(0, when, s / 3)
    },
    wake(when) {
      master.gain.cancelScheduledValues(when)
      master.gain.setTargetAtTime(level, when, 0.15)
    },
  }
}

/** The works as a xylophone: a card or plate the mouse comes onto rings a bar, higher the further right it sits. */
export function playCards(): void {
  document.addEventListener('pointerover', (e) => {
    if (e.pointerType !== 'mouse') return
    const card = e.target instanceof Element ? e.target.closest('.card, a.pack-plate, .hero-plate, .big-plate') : null
    if (!card || (e.relatedTarget instanceof Node && card.contains(e.relatedTarget))) return
    const r = card.getBoundingClientRect()
    const x = r.left + r.width / 2
    emit({ k: 'bell', f: degreeHz(degreeAt(x / innerWidth, 2, 12)), pan: panAt(x, innerWidth), level: 0.26 })
  }, { passive: true })
}
