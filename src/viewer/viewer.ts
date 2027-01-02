// The 3D viewer on a work sheet: the model drawn in ink lines (3D viewer board V-1, look A), with the drawing views
// Plan, Front, Side and Axonometric, red dimensions in mm and a block scale bar on the flat views (board V-2, B).
// The axonometric turns slowly like a turntable until the visitor drags it, picks a flat view or presses Pause.
// Loaded only on sheets with a model, by src/client/main.ts, so three.js stays off every other page.
import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import {
  EDGE_THRESHOLDS,
  FOLD_SHADOWS,
  LINE_WEIGHTS,
  outlineReach,
  KEY_TURN_DEGREES,
  KEY_TILT_DEGREES,
  bufferRatio,
  clampTilt,
  freeDirection,
  turnStep,
  viewerHint,
  LOOKS,
  LOOK_KEY,
  savedLook,
  type Look,
  TILT_RANGE,
  clearOfHint,
  FIELD,
  fieldMoves,
  fieldPush,
  shownAt,
  follow,
  frontWeight,
  turnFrom,
  turnBounds,
  type TurnBounds,
  VIEWS,
  fitFlatView,
  mm,
  scaleBarBlock,
  sizeLine,
  viewExtents,
  type SizeMm,
  type View,
} from './drawing'
import { BALLOON, LEADER, balloonNumbers, findAnchors, modelLabels, partNames, placeBalloons, placeLabels, showLabels, wantsBalloons, type Anchor, type LabelGroup } from './labels'

const SVG = 'http://www.w3.org/2000/svg'
let viewers = 0 // numbers each viewer's description, so a page could hold more than one

// Where the camera looks from in each view, and which way is up on the sheet. The model is in metres with Y up and
// its front facing +z (scripts/model.mjs turns STL files this way).
const DIRECTIONS: Record<View, [THREE.Vector3, THREE.Vector3]> = {
  plan: [new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, -1)],
  front: [new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0)],
  side: [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0)],
  axo: [new THREE.Vector3(1, 1, 1).normalize(), new THREE.Vector3(0, 1, 0)],
}

// Pass 1 draws each triangle's facing and its part's number, and the depth; this shader then inks folds (sudden
// changes of facing) and steps in depth over the model, which is filled with the paper colour (or shaded), so hidden
// edges stay hidden, as in a drawn elevation. The lines have three weights (board V-4, C and E, after technical
// illustration): folds are the thinnest; steps in depth inside the outline and the lines between a model's parts are
// a middle weight; the outline is drawn outward onto the paper, heaviest of all, with round corners. On a model made
// of parts, a fold or a small step inside one part is left out, so the parts read clearly (Molecule Studio's "each
// group"). In Clay and Colour, surface nearer the eye round a point shades it, as Goodsell's Illustrate does in a
// crevice, so the folds show without a strong light.
const EDGE_SHADER = {
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
  fragmentShader: `
    uniform sampler2D tN; uniform sampler2D tD; uniform sampler2D tH; uniform vec2 texel; uniform vec3 ink;
    uniform float nT; uniform float dT; uniform float wOut; uniform float wMid; uniform float rMax;
    uniform float wPart; uniform float deep;
    uniform float shadeOn; uniform float reach; uniform float cone; uniform float rise; uniform float strength;
    uniform float depthSpan;
    varying vec2 vUv;
    float d(vec2 o){ return texture2D(tD, vUv + o * texel).r; }
    vec3 n(vec2 o){ return texture2D(tN, vUv + o * texel).rgb * 2. - 1.; }
    float part(vec2 o){ return floor(texture2D(tN, vUv + o * texel).a * 255. + .5); }
    // a tap that falls on the paper counts as the middle pixel, so only steps inside the outline are found
    float di(vec2 o, float d0){ float v = d(o); return v >= 1. ? d0 : v; }
    void main(){
      float d0 = d(vec2(0.));
      vec3 n0 = n(vec2(0.));
      float p0 = part(vec2(0.));
      bool covered = d0 < 1.;
      bool parts = wPart > 0.;
      vec2 offs[4]; offs[0] = vec2(1., 0.); offs[1] = vec2(-1., 0.); offs[2] = vec2(0., 1.); offs[3] = vec2(0., -1.);
      float lap = -4. * d0; float fold = 0.; float gap = 0.;
      for (int k = 0; k < 4; k++) {
        float dn = d(offs[k]);
        if (parts && covered && dn < 1. && part(offs[k]) == p0) { gap = max(gap, abs(dn - d0)); lap += d0; }
        else { lap += dn; fold = max(fold, 1. - dot(n0, n(offs[k]))); }
      }
      float e = max(smoothstep(dT, dT * 1.6, abs(lap)), smoothstep(nT, nT * 1.8, fold));
      if (parts) e = max(e, smoothstep(deep, deep * 1.6, gap));
      if (wMid > 0. && covered) {
        // the same step in depth, measured wMid pixels out, inks a band about twice as wide
        float k = wMid;
        float dk = abs(di(vec2(k, 0.), d0) + di(vec2(-k, 0.), d0) + di(vec2(0., k), d0) + di(vec2(0., -k), d0) - 4. * d0);
        e = max(e, smoothstep(dT * k, dT * k * 1.6, dk));
      }
      if (parts && covered) {
        // lines between parts, centred on the boundary: half way to the other part's nearest pixel
        float best = 1e9;
        for (int i = -3; i <= 3; i++) for (int j = -3; j <= 3; j++) {
          vec2 o = vec2(float(i), float(j));
          float r = length(o);
          if (r > wPart + 1.) continue;
          if (d(o) < 1. && part(o) != p0) best = min(best, r);
        }
        e = max(e, clamp(wPart - (best - .5) + .5, 0., 1.));
      }
      if (wOut > 0. && !covered) {
        // the outline: paper within wOut of the model, from the row pass's nearest model pixel down each column
        for (int j = -8; j <= 8; j++) {
          float fj = float(j);
          if (abs(fj) > rMax) continue;
          float dx = texture2D(tH, vUv + vec2(0., fj) * texel).r * (rMax + 1.);
          if (dx > rMax) continue;
          e = max(e, clamp(wOut - (length(vec2(dx, fj)) - .5) + .5, 0., 1.));
        }
      }
      float dark = 0.;
      if (shadeOn > 0. && covered) {
        float count = 0.;
        for (int i = 0; i < 64; i++) {
          float fi = float(i) + .5;
          float r = sqrt(fi / 64.) * reach;
          float a = fi * 2.39996; // the golden angle, so the samples spread evenly over the disc
          float dn = d(vec2(cos(a), sin(a)) * r);
          if (dn >= 1.) continue;
          float dz = (d0 - dn) * depthSpan; // how much nearer the eye that point is, in pixels
          if (dz > rise && r * cone < dz + rise) count += 1.;
        }
        dark = min(count * strength, .5);
      }
      gl_FragColor = vec4(ink, 1. - (1. - e) * (1. - dark));
    }`,
}

// The outline's first half: for each pixel, how far along its row the nearest pixel of the model is (up to rMax).
// The edge shader then searches the column, so the outline costs about 4 x rMax lookups a pixel, not a whole disc.
const ROW_SHADER = {
  vertexShader: EDGE_SHADER.vertexShader,
  fragmentShader: `
    uniform sampler2D tD; uniform vec2 texel; uniform float rMax;
    varying vec2 vUv;
    void main(){
      float best = 1.;
      for (int i = 0; i <= 8; i++) {
        float fi = float(i);
        if (fi > rMax) break;
        if (texture2D(tD, vUv + vec2(fi, 0.) * texel).r < 1. || texture2D(tD, vUv - vec2(fi, 0.) * texel).r < 1.) {
          best = fi / (rMax + 1.);
          break;
        }
      }
      gl_FragColor = vec4(best, 0., 0., 1.);
    }`,
}

/** A colour token from the stylesheet as sRGB numbers, which the edge shader writes out as they are. */
function srgb(hex: string): THREE.Vector3 {
  const c = new THREE.Color()
  c.setStyle(hex, THREE.SRGBColorSpace)
  const out = { r: 0, g: 0, b: 0 }
  c.getRGB(out, THREE.SRGBColorSpace)
  return new THREE.Vector3(out.r, out.g, out.b)
}

export function startViewer(fig: HTMLElement, turnAtStart: boolean): void {
  const stage = fig.querySelector<HTMLElement>('.model-stage')
  const marks = fig.querySelector<SVGSVGElement>('.model-marks')
  const note = fig.querySelector<HTMLElement>('.model-note')
  const controlsCell = fig.querySelector<HTMLElement>('.model-controls')
  const turnButton = fig.querySelector<HTMLButtonElement>('.model-turn')
  // only on a layered model (board V-11, A)
  const layerButtons = [...fig.querySelectorAll<HTMLButtonElement>('[data-layer]')]
  const src = fig.dataset.model
  const size = (fig.dataset.size ?? '').split(' ').map(Number) as unknown as SizeMm
  if (!stage || !marks || !note || !controlsCell || !turnButton || !src || size.length !== 3) return
  if (fig.dataset.started) return
  fig.dataset.started = 'true'
  note.hidden = false
  note.textContent = 'Loading the 3D model'

  let renderer: THREE.WebGLRenderer
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
  } catch {
    note.textContent = 'This browser can’t draw the 3D model.'
    return
  }
  // The canvas is clear, so the sheet's own paper colour shows round the model in both modes.
  renderer.setClearColor(0x000000, 0)
  const canvas = renderer.domElement
  canvas.className = 'model-canvas'
  canvas.tabIndex = 0
  canvas.setAttribute('role', 'img')
  canvas.setAttribute(
    'aria-label',
    `${fig.dataset.title ?? 'The model'}, ${sizeLine(size)}, drawn in 3D. Drag it, or use the arrow keys to turn and tilt it.`,
  )
  stage.prepend(canvas)
  // A lost drawing context (the GPU reset, or too many tabs drawing) comes back blank unless asked for, then redrawn.
  canvas.addEventListener('webglcontextlost', (e) => e.preventDefault())
  canvas.addEventListener('webglcontextrestored', () => {
    drawn = ''
    resize()
    requestDraw()
  })
  // What the model shows, for a screen reader: the layer and the names of its parts, and a part named by a tap.
  const told = document.createElement('p')
  told.className = 'vh'
  told.id = `model-parts-${String(++viewers)}`
  stage.append(told)
  // the key to the balloons, under the title block, shown only while the parts are numbered (board V-13, A)
  const key = document.createElement('ol')
  key.className = 'model-key'
  key.setAttribute('aria-label', 'Parts by number')
  key.hidden = true
  fig.append(key)
  let numbers = new Map<string, number>()

  const scene = new THREE.Scene()
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.001, 10)
  const controls = new OrbitControls(cam, canvas)
  controls.enableZoom = false // the wheel and two fingers keep scrolling the page
  controls.enablePan = false
  controls.enableDamping = false
  // Dragging tilts the model only as far as its frame allows (turnBounds), so it never leaves the frame.
  controls.minPolarAngle = Math.PI / 2 - TILT_RANGE[1]
  controls.maxPolarAngle = Math.PI / 2 - TILT_RANGE[0]
  // Up and down swipes scroll the page on a phone; a sideways swipe turns the model.
  canvas.style.touchAction = 'pan-y'

  // Lines: the model filled with the paper colour, so only its inked edges show. Clay: soft grey under one light.
  const fill = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })
  const clay = new THREE.MeshStandardMaterial({ color: '#f1f1f1', roughness: 1, metalness: 0, side: THREE.DoubleSide })
  scene.add(new THREE.HemisphereLight(0xffffff, 0x9a9a9a, 1.9))
  // The light stays put while the model turns under it, as on a turntable in a studio.
  const sun = new THREE.DirectionalLight(0xffffff, 1.5)
  scene.add(sun, sun.target)
  const meshes: THREE.Mesh[] = []
  // Colour: each part in the colour the model was made with (only models made of coloured parts have it).
  const own = new Map<THREE.Mesh, THREE.Material>()
  let hasColours = false
  // facing (view normal) in rgb and the part's number in alpha, so lines can tell parts apart
  const facing = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { part: { value: 1 } },
    vertexShader: 'varying vec3 vN; void main(){ vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'uniform float part; varying vec3 vN; void main(){ vec3 n = normalize(vN) * (gl_FrontFacing ? 1. : -1.); gl_FragColor = vec4(n * .5 + .5, part / 255.); }',
  })
  let target = new THREE.WebGLRenderTarget(2, 2, { depthTexture: new THREE.DepthTexture(2, 2) })
  const edges = new THREE.ShaderMaterial({
    ...EDGE_SHADER,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    uniforms: {
      tN: { value: target.texture },
      tD: { value: target.depthTexture },
      texel: { value: new THREE.Vector2(0.5, 0.5) },
      ink: { value: new THREE.Vector3() },
      nT: { value: EDGE_THRESHOLDS.lines.fold },
      dT: { value: EDGE_THRESHOLDS.lines.depth },
      tH: { value: null },
      wOut: { value: 0 },
      wMid: { value: 0 },
      rMax: { value: 1 },
      wPart: { value: 0 },
      deep: { value: 0.01 },
      shadeOn: { value: 0 },
      reach: { value: 20 },
      cone: { value: 2 },
      rise: { value: 1 },
      strength: { value: 0.012 },
      depthSpan: { value: 1000 },
    },
  })
  const nearest = () => ({ minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter })
  // Labels: a small picture of part numbers, read back each frame to find where each label's parts show.
  let labels: LabelGroup[] = []
  let anchors: Anchor[] = []
  let silhouette: [number, number, number, number] = [0, 0, 0, 0]
  const ID_SCALE = 4 // CSS px per pixel of the picture of part numbers
  let idTarget = new THREE.WebGLRenderTarget(2, 2, { ...nearest() })
  let idPixels = new Uint8Array(16)
  let ids = new Uint8Array(4)
  let rowTarget = new THREE.WebGLRenderTarget(2, 2, { ...nearest(), depthBuffer: false })
  const rows = new THREE.ShaderMaterial({
    ...ROW_SHADER,
    depthTest: false,
    depthWrite: false,
    uniforms: {
      tD: { value: target.depthTexture },
      texel: { value: new THREE.Vector2(0.5, 0.5) },
      rMax: { value: 1 },
    },
  })
  const rowScene = new THREE.Scene()
  rowScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), rows))
  const edgeScene = new THREE.Scene()
  edgeScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), edges))
  const edgeCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)

  const box = new THREE.Box3()
  const centre = new THREE.Vector3()
  let radius = 1
  let turnRoom: TurnBounds = { half: 1, top: 1, bottom: -1 }
  // Exploring the parts (board V-11, A). Each part has its place (in its parent's space), its centre in the world,
  // its layer (0 outside), the turn from world moves to its parent's space, and how far the cursor's field has moved
  // it (a world move). The Layer buttons peel the model a layer at a time; the field moves aside only the parts of
  // the layer on show, so it opens a window one layer down; and the part under the cursor or finger is named.
  interface Part {
    at: THREE.Vector3
    mid: THREE.Vector3
    layer: number
    toLocal: THREE.Matrix3
    now: THREE.Vector3
  }
  const parts = new Map<THREE.Mesh, Part>()
  let layer = 0 // the layer on show: its parts and every deeper one
  const field = { on: false, x: 0, y: 0 } // the cursor, in CSS px on the stage, while it is over the model
  let tap: { x: number; y: number } | null = null // where a finger last tapped a part, until the next tap
  let named: { x: number; y: number; text: string } | null = null // the part under the cursor or the tap
  let names: string[] = [] // each part's name, by part number (the first label that holds it)
  let settling = false // parts still on their way
  let stepAt = 0
  let view: View | 'free' = 'axo'
  // the scale (CSS px per mm) and the shift from the stage's middle while the model is shown at its real size
  // (src/client/realsize.ts), or null on the sheet
  let real: { px: number; x: number; y: number } | null = null
  const viewChanged = () => fig.dispatchEvent(new Event('view-change'))
  let width = 1
  let height = 1
  let turning = false
  let dragging = false
  let visible = true
  let ready = false
  let frame = 0
  let last = 0
  let look: Look = 'colour'
  try {
    look = savedLook(localStorage.getItem(LOOK_KEY))
  } catch {
    // storage blocked: start in Colour
  }

  // read from the stage, where the clay look puts the white mat's colours
  const style = getComputedStyle(stage)
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)')
  const dark = matchMedia('(prefers-color-scheme: dark)')

  function readColours() {
    fill.color.setStyle(style.getPropertyValue('--paper').trim() || '#ffffff', THREE.SRGBColorSpace)
    ;(edges.uniforms.ink as { value: THREE.Vector3 }).value = srgb(style.getPropertyValue('--ink').trim() || '#111111')
  }

  /** Shows a look; `remember` keeps it for the next sheet (a look this model lacks is shown as Lines, not kept). */
  function setLook(l: Look, remember: boolean) {
    if (l === 'colour' && !hasColours) l = 'lines'
    look = l
    edges.uniforms.shadeOn!.value = FOLD_SHADOWS[l] ? 1 : 0
    stage!.classList.toggle('is-clay', l !== 'lines')
    for (const m of meshes) m.material = l === 'clay' ? clay : l === 'colour' ? (own.get(m) ?? clay) : fill
    edges.uniforms.nT!.value = EDGE_THRESHOLDS[l].fold
    edges.uniforms.dT!.value = EDGE_THRESHOLDS[l].depth
    readColours()
    for (const b of fig.querySelectorAll<HTMLButtonElement>('[data-look]')) {
      b.setAttribute('aria-pressed', String(b.dataset.look === l))
    }
    if (remember) {
      try {
        localStorage.setItem(LOOK_KEY, l)
      } catch {
        // storage blocked: the pick lasts for this page
      }
    }
    requestDraw()
  }

  let drawn = '' // the stage size and pixel ratio the buffers were last made for
  function resize() {
    width = Math.max(1, stage!.clientWidth)
    height = Math.max(1, stage!.clientHeight)
    const ratio = bufferRatio(width, height, renderer.capabilities.maxTextureSize)
    // the stage moved under a tap, so the name would point at the wrong place
    tap = null
    forgetPick()
    if (drawn === `${String(width)} ${String(height)} ${String(ratio)}`) return
    drawn = `${String(width)} ${String(height)} ${String(ratio)}`
    renderer.setPixelRatio(ratio)
    renderer.setSize(width, height, false)
    const px = renderer.getDrawingBufferSize(new THREE.Vector2())
    target.dispose()
    target = new THREE.WebGLRenderTarget(px.x, px.y, { depthTexture: new THREE.DepthTexture(px.x, px.y) })
    edges.uniforms.tN!.value = target.texture
    edges.uniforms.tD!.value = target.depthTexture
    ;(edges.uniforms.texel!.value as THREE.Vector2).set(1 / px.x, 1 / px.y)
    rowTarget.dispose()
    rowTarget = new THREE.WebGLRenderTarget(px.x, px.y, { ...nearest(), depthBuffer: false })
    rows.uniforms.tD!.value = target.depthTexture
    ;(rows.uniforms.texel!.value as THREE.Vector2).set(1 / px.x, 1 / px.y)
    edges.uniforms.tH!.value = rowTarget.texture
    // folds are one pixel apart, so every weight is a whole number of steps of 1 pixel
    const step = 1
    const outline = outlineReach(LINE_WEIGHTS.outline, step)
    edges.uniforms.wOut!.value = outline
    edges.uniforms.wMid!.value = LINE_WEIGHTS.steps * step
    edges.uniforms.rMax!.value = Math.ceil(outline + 1)
    rows.uniforms.rMax!.value = Math.ceil(outline + 1)
    idTarget.dispose()
    idTarget = new THREE.WebGLRenderTarget(Math.ceil(width / ID_SCALE), Math.ceil(height / ID_SCALE), { ...nearest() })
    idPixels = new Uint8Array(idTarget.width * idTarget.height * 4)
    ids = new Uint8Array(idTarget.width * idTarget.height)
    marks!.setAttribute('viewBox', `0 0 ${String(width)} ${String(height)}`)
    if (ready) frameCamera()
  }

  /** The hint's words: how far they reach in from the stage's right edge and down from its top, in px. */
  function hintRoom() {
    const hint = stage!.querySelector<HTMLElement>('.model-hint')
    if (!hint) return { width: 0, height: 0 }
    const words = document.createRange()
    words.selectNodeContents(hint)
    return { width: words.getBoundingClientRect().width + width - hint.offsetLeft - hint.offsetWidth, height: hint.offsetTop + hint.offsetHeight }
  }

  /** Sets the camera's box. Flat views fit the part inside the sheet's margins; the axonometric fits it turning. */
  function frameCamera() {
    if (real) {
      const pxPerUnit = real.px * 1000
      cam.left = -(width / 2 + real.x) / pxPerUnit
      cam.right = (width / 2 - real.x) / pxPerUnit
      cam.top = (height / 2 + real.y) / pxPerUnit
      cam.bottom = -(height / 2 - real.y) / pxPerUnit
    } else if (view === 'axo' || view === 'free') {
      // room for the labels at each side, unless it would leave the model less than half the width (a phone,
      // where the labels don't show)
      const side = labels.length ? labelRoom() / width : 0
      // the frame holds the whole model at every layer, so a deeper layer stays where it sits in the brain
      Object.assign(cam, clearOfHint(turnRoom, width, height, hintRoom(), side <= 0.25 ? side : 0))
    } else {
      const fit = fitFlatView(viewExtents(view, size), width, height)
      const pxPerUnit = fit.pxPerMm * 1000 // the model is in metres
      cam.left = -fit.cx / pxPerUnit
      cam.right = (width - fit.cx) / pxPerUnit
      cam.top = fit.cy / pxPerUnit
      cam.bottom = -(height - fit.cy) / pxPerUnit
    }
    cam.updateProjectionMatrix()
    // pixels per metre on screen, so the crevice shadow and the depth gap work in the model's own units
    const pxPerM = renderer.getDrawingBufferSize(new THREE.Vector2()).y / (cam.top - cam.bottom)
    edges.uniforms.depthSpan!.value = (cam.far - cam.near) * pxPerM
    // the shadows look 6 mm round each point (at most 40 pixels) and ignore rises under 0.4 mm; inside one part,
    // only steps in depth over 3 mm are inked (the orthographic depth runs evenly from near to far)
    edges.uniforms.reach!.value = Math.min(40, 0.006 * pxPerM)
    edges.uniforms.rise!.value = 0.0004 * pxPerM
    edges.uniforms.deep!.value = 0.003 / (cam.far - cam.near)
    requestDraw()
  }

  function setView(v: View) {
    view = v
    tap = null
    forgetPick()
    const [dir, up] = DIRECTIONS[v]
    cam.up.copy(up)
    cam.position.copy(centre).addScaledVector(dir, radius * 4)
    cam.near = radius * 0.01
    cam.far = radius * 8
    cam.lookAt(centre)
    controls.target.copy(centre)
    // The controls only tilt within TILT_RANGE, so letting them update a flat view would tip it; they take over
    // from wherever the camera is when the visitor starts to drag.
    if (v === 'axo') controls.update()
    frameCamera()
    for (const b of fig.querySelectorAll<HTMLButtonElement>('[data-view]')) {
      b.setAttribute('aria-pressed', String(b.dataset.view === v))
    }
    viewChanged()
  }

  function setTurning(on: boolean) {
    turning = on
    // a turning model slides out from under a tapped name
    if (on) tap = null
    turnButton!.textContent = on ? 'Pause' : 'Turn'
    // a dragged view turns on from its own angle; a flat view goes back to the axonometric
    if (on && turnFrom(view) !== view) setView('axo')
    last = 0
    requestDraw()
  }

  /** Turns the camera round the model's vertical axis, as if the model stood on a turntable. */
  function turnBy(radians: number) {
    const offset = cam.position.clone().sub(centre)
    offset.applyAxisAngle(new THREE.Vector3(0, 1, 0), radians)
    cam.position.copy(centre).add(offset)
    cam.lookAt(centre)
  }

  /** Tilts the camera up or down round the model, inside TILT_RANGE, keeping its bearing. */
  function tiltBy(radians: number) {
    const offset = cam.position.clone().sub(centre)
    const flat = Math.hypot(offset.x, offset.z)
    const bearing = Math.atan2(offset.x, offset.z)
    const e = clampTilt(Math.atan2(offset.y, flat) + radians)
    const d = offset.length()
    cam.position.set(Math.cos(e) * Math.sin(bearing), Math.sin(e), Math.cos(e) * Math.cos(bearing)).multiplyScalar(d).add(centre)
    cam.lookAt(centre)
  }

  function leaveDrawnView() {
    if (view === 'free') return
    // A flat view turned by hand becomes a free view: up is up again (the plan's is the back of the model), and a
    // view outside the tilt the visitor can drag to comes into it, so drags and the arrow keys turn it as they should.
    if (view !== 'axo') {
      const offset = cam.position.clone().sub(centre)
      const [x, y, z] = freeDirection([offset.x, offset.y, offset.z].map((v) => v / (offset.length() || 1)) as [number, number, number])
      cam.up.set(0, 1, 0)
      cam.position.set(x, y, z).multiplyScalar(offset.length()).add(centre)
      cam.lookAt(centre)
    }
    view = 'free'
    for (const b of fig.querySelectorAll<HTMLButtonElement>('[data-view]')) b.setAttribute('aria-pressed', 'false')
    frameCamera()
    viewChanged()
  }

  function requestDraw() {
    if (!frame) frame = requestAnimationFrame(tick)
  }

  function tick(now: number) {
    frame = 0
    if (turning && visible) {
      if (last) turnBy(turnStep(now - last))
      last = now
      frame = requestAnimationFrame(tick)
    } else {
      last = 0
    }
    if (settling || field.on) stepParts(now)
    else stepAt = 0
    draw()
  }

  /** Whether the field can work now: a model of parts, over the axonometric, not while dragging, nor with reduced motion. */
  function fieldWorks() {
    return field.on && parts.size > 1 && hasColours && !dragging && ready && (view === 'axo' || view === 'free') && !reduceMotion.matches
  }

  /** Where the field puts a part (a world move), into `out`: only the parts of the layer on show move. */
  function goal(p: Part, out: THREE.Vector3, r: number, pxPerM: number, right: THREE.Vector3, up: THREE.Vector3, toward: THREE.Vector3) {
    out.set(0, 0, 0)
    if (!fieldWorks() || !fieldMoves(p.layer, layer)) return out
    // the part's centre on the stage, from where it sits still, so the field never chases its own moves
    const n = p.mid.clone().project(cam)
    const sx = ((n.x + 1) / 2) * width
    const sy = ((1 - n.y) / 2) * height
    // a part right under the cursor moves outward, away from the model's middle
    const c = centre.clone().project(cam)
    const away: [number, number] = [field.x - ((c.x + 1) / 2) * width, field.y - ((1 - c.y) / 2) * height]
    const [px, py] = fieldPush(sx - field.x, sy - field.y, r, away)
    if (!px && !py) return out
    const w = frontWeight(p.mid.clone().sub(centre).dot(toward), radius) / pxPerM
    return out.addScaledVector(right, px * w).addScaledVector(up, -py * w)
  }

  /** Moves each part a step toward where the field puts it; keeps the frames coming until every part has arrived. */
  function stepParts(now: number) {
    const dt = stepAt ? Math.min(50, now - stepAt) : 16
    stepAt = now
    const tau = reduceMotion.matches ? 0 : undefined
    const r = FIELD.share * Math.min(width, height)
    const pxPerM = height / (cam.top - cam.bottom)
    const right = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0)
    const up = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 1)
    const toward = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 2)
    const want = new THREE.Vector3()
    const local = new THREE.Vector3()
    let far = 0
    for (const [m, p] of parts) {
      goal(p, want, r, pxPerM, right, up, toward)
      p.now.set(follow(p.now.x, want.x, dt, tau), follow(p.now.y, want.y, dt, tau), follow(p.now.z, want.z, dt, tau))
      const off = p.now.distanceTo(want)
      if (off < radius * 1e-4) p.now.copy(want)
      far = Math.max(far, off)
      m.position.copy(p.at).add(local.copy(p.now).applyMatrix3(p.toLocal))
    }
    // the leader lines come back once the parts have stopped
    settling = far >= radius * 1e-4
    if (settling) requestDraw()
  }

  /** Shows a layer: its parts and every deeper one. A peeled layer belongs to the axonometric, as a cutaway does. */
  function setLayer(k: number) {
    if (!ready || !layerButtons.length) return
    layer = Math.min(Math.max(0, k), layerButtons.length - 1)
    for (const [m, p] of parts) m.visible = shownAt(p.layer, layer)
    for (const b of layerButtons) b.setAttribute('aria-pressed', String(Number(b.dataset.layer) === layer))
    if (layer > 0 && view !== 'axo' && view !== 'free') {
      setView('axo')
      setTurning(!reduceMotion.matches)
    }
    tap = null
    forgetPick()
    settling = true
    told.textContent = layerText()
    requestDraw()
  }

  /** The layer on show and the names of its parts, for a screen reader. */
  function layerText(): string {
    const shown = [...new Set(meshes.flatMap((m, i) => (m.visible && names[i + 1] ? [names[i + 1]!] : [])))]
    const button = layerButtons[layer]
    const where = button ? `Layer ${button.textContent ?? ''}. ` : ''
    return shown.length ? `${where}Parts shown: ${shown.join(', ')}.` : ''
  }

  /** The cursor's field: follows the cursor over the stage, and lets the parts go back when it leaves. */
  let pointer: { x: number; y: number } | null = null
  // (an arrow, so it keeps the stage found above)
  const moveField = () => {
    const was = field.on
    if (pointer) {
      const r = stage.getBoundingClientRect()
      field.x = pointer.x - r.left
      field.y = pointer.y - r.top
      field.on = field.x >= 0 && field.y >= 0 && field.x <= r.width && field.y <= r.height
    } else {
      field.on = false
    }
    // only a model of named or coloured parts answers the cursor; the others needn't redraw for it
    if ((field.on || was) && ready && hasColours && parts.size > 1) {
      settling = true
      requestDraw()
    }
  }

  /** The part number at a point on the stage (CSS px), read from a small picture of part numbers; 0 for paper. */
  const pickBuffer = new Uint8Array(4)
  function partAt(x: number, y: number): number {
    const px = Math.floor(x / ID_SCALE)
    const py = idTarget.height - 1 - Math.floor(y / ID_SCALE)
    if (px < 0 || py < 0 || px >= idTarget.width || py >= idTarget.height) return 0
    scene.overrideMaterial = facing
    renderer.setRenderTarget(idTarget)
    renderer.setClearColor(0x8080ff, 0)
    renderer.clear()
    renderer.render(scene, cam)
    scene.overrideMaterial = null
    renderer.readRenderTargetPixels(idTarget, px, py, 1, 1, pickBuffer)
    renderer.setRenderTarget(null)
    renderer.setClearColor(0x000000, 0)
    return pickBuffer[3] ?? 0
  }

  /**
   * Names the part under the cursor (or the last tap), in the axonometric. Reading a pixel back waits for the GPU, so
   * while the model turns or opens under a still cursor the part is looked up about ten times a second, not every
   * frame; a one-off change (a layer, a view, a key) looks again at once (forgetPick).
   */
  let picked = { x: -1, y: -1, at: 0, part: 0 }
  const forgetPick = () => {
    picked.x = -1
  }
  function findName() {
    named = null
    if (!names.length || (view !== 'axo' && view !== 'free') || dragging) return
    const at = field.on ? field : tap
    if (!at) return
    const now = performance.now()
    if (at.x !== picked.x || at.y !== picked.y || now - picked.at > 100) picked = { x: at.x, y: at.y, at: now, part: partAt(at.x, at.y) }
    const text = names[picked.part]
    if (text) named = { x: at.x, y: at.y, text }
  }

  function draw() {
    if (!ready) return
    scene.overrideMaterial = facing
    renderer.setRenderTarget(target)
    renderer.setClearColor(0x8080ff, 0)
    renderer.clear()
    renderer.render(scene, cam)
    scene.overrideMaterial = null
    if ((edges.uniforms.wOut!.value as number) > 0) {
      renderer.setRenderTarget(rowTarget)
      renderer.render(rowScene, edgeCam)
    }
    renderer.setRenderTarget(null)
    renderer.setClearColor(0x000000, 0)
    renderer.clear()
    renderer.render(scene, cam)
    renderer.autoClear = false
    renderer.render(edgeScene, edgeCam)
    renderer.autoClear = true
    findName()
    findLabels()
    drawMarks()
  }

  /** Draws the part numbers small, reads them back, and finds each label's anchor and the model's outline. */
  function findLabels() {
    anchors = []
    // while the cursor or a tap names one part, that name is the only one, so the eye goes to it
    if (!labels.length || named || real || !showLabels(look, turning || dragging || settling)) return
    scene.overrideMaterial = facing
    renderer.setRenderTarget(idTarget)
    renderer.setClearColor(0x8080ff, 0)
    renderer.clear()
    renderer.render(scene, cam)
    scene.overrideMaterial = null
    renderer.readRenderTargetPixels(idTarget, 0, 0, idTarget.width, idTarget.height, idPixels)
    renderer.setRenderTarget(null)
    renderer.setClearColor(0x000000, 0)
    const w = idTarget.width
    const h = idTarget.height
    let lo = w
    let hi = -1
    let top = h
    let bottom = -1
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        // WebGL reads rows from the bottom up
        const v = idPixels[((h - 1 - y) * w + x) * 4 + 3] ?? 0
        ids[y * w + x] = v
        if (v) {
          lo = Math.min(lo, x)
          hi = Math.max(hi, x)
          top = Math.min(top, y)
          bottom = y
        }
      }
    if (hi < 0) return
    silhouette = [lo * ID_SCALE, (hi + 1) * ID_SCALE, top * ID_SCALE, (bottom + 1) * ID_SCALE]
    // a dot lands at least 16 CSS px inside the area it names, so a sliver at the outline gets no label
    anchors = findAnchors(ids, w, h, labels, 16 / ID_SCALE).map((a) => ({ ...a, x: a.x * ID_SCALE, y: a.y * ID_SCALE }))
  }

  /** The labels' leaders, each over a halo in the paper's colour, with a dot on the surface and the name level. */
  function drawLabels(right: number) {
    if (!showLabels(look, false)) key.hidden = true
    // nothing found while the model moves or one part is named: the key stays as it was, so the page doesn't jump
    if (!anchors.length) return
    const row = 20 // the names are 13 px
    const [x0, x1, y0, y1] = silhouette
    // the largest areas first: when the names don't all fit, the smallest areas' names go, one at a time, and a
    // sheet too small for even one column of names (a phone) shows none rather than cut ones
    let shown = [...anchors].sort((a, b) => b.area - a.area)
    let kept: SVGElement[] = []
    while (shown.length) {
      const drawn: SVGElement[] = []
      kept = drawn
      let fits = true
      for (const p of placeLabels(shown, x0, Math.max(x1, right), y0, y1, height, row)) {
        const points = `${String(p.ax)},${String(p.ay)} ${String(p.ex)},${String(p.ey)} ${String(p.tx)},${String(p.ey)}`
        drawn.push(mark('polyline', { class: 'label-halo', points }))
        drawn.push(mark('circle', { class: 'label-halo-dot', cx: p.ax, cy: p.ay, r: LEADER.dot / 2 + LEADER.halo / 2 }))
        drawn.push(mark('polyline', { class: 'label-line', points }))
        drawn.push(mark('circle', { class: 'label-dot', cx: p.ax, cy: p.ay, r: LEADER.dot / 2 }))
        const left = p.side === 'left'
        const t = mark('text', { class: 'label-text', x: p.tx + (left ? -4 : 4), y: p.ey + 4, 'text-anchor': left ? 'end' : 'start' }, p.text)
        drawn.push(t)
        const w = t.getComputedTextLength()
        if ((left ? p.tx - 4 - w < 4 : p.tx + 4 + w > width - 4) || p.ey + 4 > height || p.ey - 12 < 0) fits = false
      }
      if (fits) break
      for (const e of drawn) e.remove()
      kept = []
      shown = shown.slice(0, -1)
    }
    if (!wantsBalloons(anchors.length, shown.length)) {
      key.hidden = true
      return
    }
    // too few names fit: a numbered balloon on each part instead, and the key below
    for (const e of kept) e.remove()
    const placed = placeBalloons(anchors, width, height)
    for (const a of placed) {
      mark('circle', { class: 'balloon', cx: a.x, cy: a.y, r: BALLOON.r })
      mark('text', { class: 'balloon-text', x: a.x, y: a.y + 4, 'text-anchor': 'middle' }, String(numbers.get(a.text) ?? ''))
    }
    // the key lists the parts of the layer on show (so it changes with the layer, not as the model turns); a part
    // turned away, or whose balloon would touch a bigger one, is listed in grey with a dashed ring
    const on = new Set(placed.map((a) => a.text))
    const inLayer = new Set(labels.filter((l) => l.parts.some((n) => meshes[n - 1]?.visible)).map((l) => l.text))
    for (const li of key.children as HTMLCollectionOf<HTMLElement>) {
      const text = li.dataset.text ?? ''
      li.hidden = !inLayer.has(text)
      li.classList.toggle('is-off', !on.has(text))
    }
    key.hidden = false
  }

  let labelWidth = -1
  /** Room a column of labels takes beside the model, in px: the gap, the shoulder and the widest name. */
  function labelRoom(): number {
    if (labelWidth < 0) {
      labelWidth = 0
      for (const l of labels) {
        const t = mark('text', { class: 'label-text' }, l.text)
        labelWidth = Math.max(labelWidth, t.getComputedTextLength())
        t.remove()
      }
    }
    return LEADER.gap + LEADER.shoulder + 4 + labelWidth + 4
  }

  /** Every point's height above the middle and distance from the turning axis, for turnBounds. */
  function measureTurn(root: THREE.Object3D): TurnBounds {
    const up: number[] = []
    const out: number[] = []
    const p = new THREE.Vector3()
    root.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return
      const position = (o.geometry as THREE.BufferGeometry).getAttribute('position')
      for (let i = 0; i < position.count; i++) {
        p.fromBufferAttribute(position, i).applyMatrix4(o.matrixWorld).sub(centre)
        up.push(p.y)
        out.push(Math.hypot(p.x, p.z))
      }
    })
    return turnBounds(up, out)
  }

  function mark(tag: string, attrs: Record<string, string | number>, text?: string): SVGTextElement {
    const e = document.createElementNS(SVG, tag) as SVGTextElement
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v))
    if (text !== undefined) e.textContent = text
    marks!.appendChild(e)
    return e
  }

  /**
   * The name of the part under the cursor or the tap, in the leader lines' style: a dot on the part, a leader up and
   * out to a level shoulder, the name beside it (to the left near the stage's right edge).
   */
  function drawName() {
    if (!named) return
    const { x, y, text } = named
    const left = x > width / 2
    const up = y > 48 ? -1 : 1
    const ex = x + (left ? -1 : 1) * 28
    const ey = y + up * 28
    const tx = ex + (left ? -1 : 1) * LEADER.shoulder
    const points = `${String(x)},${String(y)} ${String(ex)},${String(ey)} ${String(tx)},${String(ey)}`
    mark('polyline', { class: 'label-halo', points })
    mark('circle', { class: 'label-halo-dot', cx: x, cy: y, r: LEADER.dot / 2 + LEADER.halo / 2 })
    mark('polyline', { class: 'label-line', points })
    mark('circle', { class: 'label-dot', cx: x, cy: y, r: LEADER.dot / 2 })
    const t = mark('text', { class: 'label-text live-name', x: tx + (left ? -4 : 4), y: ey + 4, 'text-anchor': left ? 'end' : 'start' }, text)
    // a halo behind the name, so it reads over the model
    const b = t.getBBox()
    const halo = document.createElementNS(SVG, 'rect')
    for (const [k, v] of Object.entries({ class: 'name-halo', x: b.x - 3, y: b.y - 1, width: b.width + 6, height: b.height + 2 })) halo.setAttribute(k, String(v))
    marks!.insertBefore(halo, t)
  }

  /** Red dimensions round a flat view's part, with 45° ticks, and a four-block scale bar at the bottom left. */
  function drawMarks() {
    marks!.replaceChildren()
    if (view === 'axo' || view === 'free') {
      stage!.classList.remove('is-under-hint')
      // the field's ring, a thin dashed circle round the cursor
      if (fieldWorks()) mark('circle', { class: 'field-ring', cx: field.x, cy: field.y, r: FIELD.share * Math.min(width, height) })
      drawLabels(0)
      drawName()
      return
    }
    const pxPerMm = height / ((cam.top - cam.bottom) * 1000)
    const corners: [number, number][] = []
    for (const x of [box.min.x, box.max.x])
      for (const y of [box.min.y, box.max.y])
        for (const z of [box.min.z, box.max.z]) {
          const p = new THREE.Vector3(x, y, z).project(cam)
          corners.push([((p.x + 1) / 2) * width, ((1 - p.y) / 2) * height])
        }
    const xs = corners.map((c) => c[0])
    const ys = corners.map((c) => c[1])
    const [sx0, sx1, sy0, sy1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
    const [across, up] = viewExtents(view, size)
    const block = scaleBarBlock(pxPerMm, Math.min(sx1 - sx0, width - 48)) // a model bigger than the window, at its real size
    const bw = block * pxPerMm
    const x0 = 24
    const y0 = height - 34
    for (let i = 0; i < 4; i++) {
      mark('rect', { class: i % 2 ? 'bar-open' : 'bar-solid', x: x0 + i * bw, y: y0, width: bw, height: 6 })
    }
    mark('text', { class: 'bar-text', x: x0, y: y0 + 20 }, '0')
    mark('text', { class: 'bar-text', x: x0 + 4 * bw, y: y0 + 20, 'text-anchor': 'end' }, mm(4 * block))
    const tick = (x: number, y: number) => mark('line', { class: 'dim-tick', x1: x - 5, y1: y + 5, x2: x + 5, y2: y - 5 })

    const dy = sy1 + 28
    mark('line', { class: 'dim-ext', x1: sx0, y1: sy1 + 6, x2: sx0, y2: dy + 6 })
    mark('line', { class: 'dim-ext', x1: sx1, y1: sy1 + 6, x2: sx1, y2: dy + 6 })
    mark('line', { class: 'dim-line', x1: sx0 - 8, y1: dy, x2: sx1 + 8, y2: dy })
    tick(sx0, dy)
    tick(sx1, dy)
    const wide = mark('text', { class: 'dim-text', x: (sx0 + sx1) / 2, y: dy - 6, 'text-anchor': 'middle' }, mm(across))
    // a value wider than what it measures goes under its line, clear of the lines down from the part: at its real size
    // the mouse brain's 10.3 mm was struck through by them (QA, 2 Jan 2027)
    if (wide.getComputedTextLength() + 12 > sx1 - sx0) wide.setAttribute('y', String(dy + 22))

    const dx = sx1 + 28
    // a flat view fills the height, so the hint steps aside where it would run into the drawing (QA, 2 Jan 2027)
    const room = hintRoom()
    stage!.classList.toggle('is-under-hint', dx + 12 > width - room.width && sy0 - 8 < room.height)
    mark('line', { class: 'dim-ext', x1: sx1 + 6, y1: sy0, x2: dx + 6, y2: sy0 })
    mark('line', { class: 'dim-ext', x1: sx1 + 6, y1: sy1, x2: dx + 6, y2: sy1 })
    mark('line', { class: 'dim-line', x1: dx, y1: sy0 - 8, x2: dx, y2: sy1 + 8 })
    tick(dx, sy0)
    tick(dx, sy1)
    const ty = (sy0 + sy1) / 2
    // Read from the right of the sheet, as ISO 129 dimensions are: bottom to top, beside the line. A short
    // dimension that can't hold its value between the ticks has it written level, past the line (ISO 129's other
    // method, read from the bottom; a small mix, kept so the value never runs off its own line).
    const label = mark('text', { class: 'dim-text', x: dx - 6, y: ty, transform: `rotate(-90 ${String(dx - 6)} ${String(ty)})`, 'text-anchor': 'middle' }, mm(up))
    if (label.getComputedTextLength() + 12 > sy1 - sy0) {
      label.removeAttribute('transform')
      label.setAttribute('x', String(dx + 10))
      label.setAttribute('y', String(ty + 4))
      label.setAttribute('text-anchor', 'start')
    }
    drawLabels(dx + 12)
  }

  // The visitor's own turn stops the turntable and leaves the drawn view, once the model really moves: a press that
  // doesn't move it (a click, or a tap to name a part) leaves the turntable and the drawn view as they were.
  let pressed = false
  controls.addEventListener('start', () => {
    pressed = true
  })
  // the labels come back once the visitor lets go
  controls.addEventListener('end', () => {
    pressed = false
    if (!dragging) return
    dragging = false
    settling = parts.size > 0
    forgetPick()
    requestDraw()
  })
  controls.addEventListener('change', () => {
    if (pressed && !dragging) {
      dragging = true
      tap = null
      settling = parts.size > 0
      setTurning(false)
      leaveDrawnView()
    }
    requestDraw()
  })
  // Left and Right turn the model, Up and Down tilt it (as a drag does).
  const keyMoves: Record<string, [number, number]> = { ArrowLeft: [-KEY_TURN_DEGREES, 0], ArrowRight: [KEY_TURN_DEGREES, 0], ArrowUp: [0, KEY_TILT_DEGREES], ArrowDown: [0, -KEY_TILT_DEGREES] }
  canvas.addEventListener('keydown', (e) => {
    const move = keyMoves[e.key]
    if (!ready || !move) return
    e.preventDefault()
    setTurning(false)
    leaveDrawnView()
    if (move[0]) turnBy((move[0] * Math.PI) / 180)
    if (move[1]) tiltBy((move[1] * Math.PI) / 180)
    forgetPick()
    requestDraw()
  })
  for (const b of fig.querySelectorAll<HTMLButtonElement>('[data-view]')) {
    b.addEventListener('click', () => {
      const v = b.dataset.view as View
      if (!VIEWS.includes(v)) return
      // a flat view carries the whole model's real dimensions, so it shows the whole model
      if (v !== 'axo' && layer > 0) setLayer(0)
      setView(v)
      // the turntable belongs to the axonometric: a flat view stands still, and the axonometric turns again
      setTurning(v === 'axo' && !reduceMotion.matches)
    })
  }
  for (const b of fig.querySelectorAll<HTMLButtonElement>('[data-look]')) {
    b.addEventListener('click', () => {
      const l = b.dataset.look as Look
      if (LOOKS.includes(l)) setLook(l, true)
    })
  }
  turnButton.addEventListener('click', () => setTurning(!turning))
  for (const b of layerButtons) b.addEventListener('click', () => setLayer(Number(b.dataset.layer)))
  // The field follows a mouse or a pen. A finger has no hover, so a tap names the part under it instead (and stops
  // the turntable, so the part stays under the name); a tap on the paper puts the name away.
  stage.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return
    pointer = { x: e.clientX, y: e.clientY }
    moveField()
  })
  stage.addEventListener('pointerleave', (e) => {
    if (e.pointerType === 'touch') return
    pointer = null
    moveField()
  })
  // A drag holds the pointer, so the stage hears no leave while it lasts: when the drag lets go, the field goes where
  // the pointer is (off, past the stage); and leaving the window or the page losing focus puts it away.
  canvas.addEventListener('lostpointercapture', (e) => {
    if (e.pointerType === 'touch') return
    pointer = { x: e.clientX, y: e.clientY }
    moveField()
  })
  const fieldAway = () => {
    if (!pointer) return
    pointer = null
    moveField()
  }
  document.addEventListener('pointerout', (e) => {
    if (!e.relatedTarget) fieldAway()
  })
  addEventListener('blur', fieldAway)
  // scrolling under a still cursor moves the stage beneath it
  addEventListener('scroll', () => pointer && moveField(), { passive: true })
  let down: { x: number; y: number } | null = null
  stage.addEventListener('pointerdown', (e) => {
    down = e.pointerType === 'touch' ? { x: e.clientX, y: e.clientY } : null
  })
  stage.addEventListener('pointerup', (e) => {
    if (!down || e.pointerType !== 'touch' || !ready || !names.length) return
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y)
    down = null
    if (moved > 8) return
    const r = stage.getBoundingClientRect()
    const x = e.clientX - r.left
    const y = e.clientY - r.top
    tap = partAt(x, y) ? { x, y } : null
    if (tap) setTurning(false)
    forgetPick()
    const text = tap ? names[partAt(x, y)] : undefined
    told.textContent = text ?? layerText()
    requestDraw()
  })
  reduceMotion.addEventListener('change', () => {
    if (reduceMotion.matches) setTurning(false)
  })
  dark.addEventListener('change', () => {
    readColours()
    requestDraw()
  })
  new ResizeObserver(() => resize()).observe(stage)
  // the model as it stood on the sheet, to go back to when its real size is closed
  let onSheet: { view: View | 'free'; at: THREE.Vector3; layer: number; turning: boolean } | null = null
  fig.addEventListener('real-size-open', () => {
    onSheet = { view, at: cam.position.clone(), layer, turning }
  })
  fig.addEventListener('real-size-close', () => {
    real = null
    if (!onSheet) return
    const was = onSheet
    onSheet = null
    setView(was.view === 'free' ? 'axo' : was.view)
    if (layer !== was.layer) setLayer(was.layer)
    if (was.view === 'axo' || was.view === 'free') {
      cam.position.copy(was.at)
      cam.lookAt(centre)
      if (was.view === 'free') leaveDrawnView()
    }
    setTurning(was.turning && !reduceMotion.matches)
  })
  fig.addEventListener('real-size', (e) => {
    real = (e as CustomEvent<typeof real>).detail
    if (ready) frameCamera()
  })
  // Turning stops while the viewer is scrolled out of sight, and picks up where it was.
  new IntersectionObserver((seen) => {
    visible = seen.some((s) => s.isIntersecting)
    if (visible) requestDraw()
  }).observe(fig)

  /** The size in the title block opens the model at that size (src/client/realsize.ts, its own file). */
  function offerRealSize() {
    const cell = fig.querySelector<HTMLElement>('.model-size')
    if (!cell || cell.querySelector('button')) return
    const words = cell.textContent ?? ''
    const wrap = document.createElement('span')
    wrap.className = 'has-tip'
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'model-real'
    button.textContent = words
    button.setAttribute('aria-label', `${words}. See it at its real size`)
    const tip = document.createElement('span')
    tip.className = 'tip'
    tip.setAttribute('role', 'tooltip')
    tip.textContent = 'See it at its real size, with a bank card'
    wrap.append(button, tip)
    cell.replaceChildren(wrap)
    button.addEventListener('click', (e) => {
      if (e.detail) button.blur() // no tooltip left up
      import('../client/realsize').then((m) => m.openRealSize(fig)).catch(() => {
        tip.textContent = told.textContent = 'This didn’t load. Reload the page to try again.'
      })
    })
  }

  readColours()
  resize()
  const loader = new GLTFLoader()
  loader.setMeshoptDecoder(MeshoptDecoder)
  loader.load(
    src,
    (gltf) => {
      gltf.scene.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return
        meshes.push(o)
        const part = meshes.length
        o.onBeforeRender = () => {
          facing.uniforms.part!.value = Math.min(255, part)
          facing.uniformsNeedUpdate = true
        }
        const material = o.material as THREE.MeshStandardMaterial
        if (material.isMeshStandardMaterial) {
          // Goodsell's even colour: the shadows and the lines alone show the form
          own.set(o, new THREE.MeshBasicMaterial({ color: material.color, side: THREE.DoubleSide }))
        }
        // Models made with `npm run model` carry smooth normals from the full-detail surface. For any other model
        // they are worked out here, so curved surfaces read as one surface and only real folds and outlines are inked.
        const geometry = o.geometry as THREE.BufferGeometry
        if (!geometry.getAttribute('normal')) geometry.computeVertexNormals()
      })
      hasColours = (gltf.scene.userData as { colours?: unknown }).colours === true && own.size > 1
      labels = modelLabels(gltf.scene.userData).filter((l) => l.parts.every((p) => p <= Math.min(255, meshes.length)))
      numbers = balloonNumbers(labels)
      key.replaceChildren(
        ...[...numbers].map(([text, n]) => {
          const li = document.createElement('li')
          li.dataset.text = text
          const b = document.createElement('span')
          b.className = 'key-n'
          b.textContent = String(n)
          li.append(b, ` ${text}`)
          return li
        }),
      )
      edges.uniforms.wPart!.value = hasColours ? LINE_WEIGHTS.parts : 0
      scene.add(gltf.scene)
      gltf.scene.updateMatrixWorld(true)
      box.setFromObject(gltf.scene)
      box.getCenter(centre)
      radius = box.getBoundingSphere(new THREE.Sphere()).radius || 1
      turnRoom = measureTurn(gltf.scene)
      // each part's centre in the world, its layer, and the turn into its parent's space (the camera turns, never
      // the model, so these hold)
      const layerOf = new Map<number, number>()
      const layered = (gltf.scene.userData as { layers?: unknown }).layers
      if (Array.isArray(layered) && layered.length === layerButtons.length)
        layered.forEach((l: unknown, i) => {
          for (const n of ((l as { parts?: unknown } | null)?.parts as unknown[] | undefined) ?? []) if (Number.isInteger(n)) layerOf.set((n as number) + 1, i)
        })
      meshes.forEach((m, i) => {
        const mid = new THREE.Box3().setFromObject(m).getCenter(new THREE.Vector3())
        const parent = m.parent ?? gltf.scene
        parts.set(m, {
          at: m.position.clone(),
          mid,
          layer: layerOf.get(i + 1) ?? 0,
          toLocal: new THREE.Matrix3().setFromMatrix4(parent.matrixWorld).invert(),
          now: new THREE.Vector3(),
        })
      })
      // each part's name for the hover and the tap: the first label that holds it, then the names kept for the
      // cursor alone (small areas, never a standing label)
      names = []
      const hoverOnly = modelLabels({ labels: (gltf.scene.userData as { names?: unknown }).names })
      if (hasColours) names = partNames(labels, hoverOnly)
      sun.position.copy(centre).add(new THREE.Vector3(-0.6, 1, 0.8).multiplyScalar(radius * 3))
      sun.target.position.copy(centre)
      ready = true
      note.hidden = true
      controlsCell.hidden = false
      const hint = document.createElement('span')
      hint.className = 'model-hint'
      // on a touch screen an up or down swipe scrolls the page, so only a sideways one turns the model
      const coarse = matchMedia('(pointer: coarse)').matches
      // the cursor's ring opens a model of parts only when motion isn't reduced
      const { short, long } = viewerHint(coarse, names.length > 0, parts.size > 1 && !reduceMotion.matches)
      hint.textContent = short
      stage.append(hint)
      // the longer hint, for a model whose parts have names, only where it fits on one line (on the narrowest
      // phones it would cover the model)
      if (names.length) {
        const one = hint.offsetHeight
        hint.textContent = long
        if (hint.offsetHeight > one) hint.textContent = short
      }
      setLook(look, false)
      setView('axo')
      setTurning(turnAtStart && !reduceMotion.matches)
      // a screen reader hears the parts' names after the canvas's own label
      told.textContent = layerText()
      if (told.textContent) canvas.setAttribute('aria-describedby', told.id)
      // live only from now, so the list isn't read out as the model loads, only when a layer or a tap changes it
      told.setAttribute('aria-live', 'polite')
      // the labels' column is measured in the sheet's font, which may arrive after the model
      void document.fonts.ready.then(() => {
        labelWidth = -1
        frameCamera()
      })
      offerRealSize()
      fig.dataset.ready = 'true'
    },
    undefined,
    () => {
      note.textContent = 'The 3D model didn’t load. Reload the page to try again.'
    },
  )
}
