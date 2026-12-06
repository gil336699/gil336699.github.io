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
  KEY_TURN_DEGREES,
  LOOKS,
  LOOK_KEY,
  savedLook,
  type Look,
  TILT_RANGE,
  fitTurntable,
  turnBounds,
  type TurnBounds,
  TURN_SECONDS,
  VIEWS,
  fitFlatView,
  mm,
  scaleBarBlock,
  sizeLine,
  viewExtents,
  type SizeMm,
  type View,
} from './drawing'

const SVG = 'http://www.w3.org/2000/svg'

// Where the camera looks from in each view, and which way is up on the sheet. The model is in metres with Y up and
// its front facing +z (scripts/model.mjs turns STL files this way).
const DIRECTIONS: Record<View, [THREE.Vector3, THREE.Vector3]> = {
  plan: [new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, -1)],
  front: [new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0)],
  side: [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0)],
  axo: [new THREE.Vector3(1, 1, 1).normalize(), new THREE.Vector3(0, 1, 0)],
}

// Pass 1 draws each triangle's facing and depth; this shader then finds creases (sudden changes of facing) and
// outlines (jumps in depth) and inks them over the model, which is filled with the paper colour, so hidden edges
// stay hidden, as in a drawn elevation.
const EDGE_SHADER = {
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
  fragmentShader: `
    uniform sampler2D tN; uniform sampler2D tD; uniform vec2 texel; uniform vec3 ink; uniform float nT; uniform float dT;
    varying vec2 vUv;
    float d(vec2 o){ return texture2D(tD, vUv + o * texel).r; }
    vec3 n(vec2 o){ return texture2D(tN, vUv + o * texel).rgb * 2. - 1.; }
    void main(){
      float d0 = d(vec2(0.));
      float de = abs(d(vec2(1.,0.)) + d(vec2(-1.,0.)) + d(vec2(0.,1.)) + d(vec2(0.,-1.)) - 4. * d0);
      vec3 n0 = n(vec2(0.));
      float ne = 1. - min(min(dot(n0, n(vec2(1.,0.))), dot(n0, n(vec2(-1.,0.)))), min(dot(n0, n(vec2(0.,1.))), dot(n0, n(vec2(0.,-1.)))));
      float e = max(smoothstep(dT, dT * 1.6, de), smoothstep(nT, nT * 1.8, ne));
      gl_FragColor = vec4(ink, e);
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
    `${fig.dataset.title ?? 'The model'}, ${sizeLine(size)}, drawn in 3D. Drag it or use the arrow keys to turn it.`,
  )
  stage.prepend(canvas)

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
  const facing = new THREE.MeshNormalMaterial({ side: THREE.DoubleSide })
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
    },
  })
  const edgeScene = new THREE.Scene()
  edgeScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), edges))
  const edgeCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)

  const box = new THREE.Box3()
  const centre = new THREE.Vector3()
  let radius = 1
  let turnRoom: TurnBounds = { half: 1, top: 1, bottom: -1 }
  let view: View | 'free' = 'axo'
  let width = 1
  let height = 1
  let turning = false
  let visible = true
  let ready = false
  let frame = 0
  let last = 0
  let look: Look = 'lines'
  try {
    look = savedLook(localStorage.getItem(LOOK_KEY))
  } catch {
    // storage blocked: start with the lines
  }

  // read from the stage, where the clay look puts the white mat's colours
  const style = getComputedStyle(stage)
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)')
  const dark = matchMedia('(prefers-color-scheme: dark)')

  function readColours() {
    fill.color.setStyle(style.getPropertyValue('--paper').trim() || '#ffffff', THREE.SRGBColorSpace)
    ;(edges.uniforms.ink as { value: THREE.Vector3 }).value = srgb(style.getPropertyValue('--ink').trim() || '#111111')
  }

  function setLook(l: Look) {
    look = l
    stage!.classList.toggle('is-clay', l === 'clay')
    for (const m of meshes) m.material = l === 'clay' ? clay : fill
    edges.uniforms.nT!.value = EDGE_THRESHOLDS[l].fold
    edges.uniforms.dT!.value = EDGE_THRESHOLDS[l].depth
    readColours()
    for (const b of fig.querySelectorAll<HTMLButtonElement>('[data-look]')) {
      b.setAttribute('aria-pressed', String(b.dataset.look === l))
    }
    try {
      localStorage.setItem(LOOK_KEY, l)
    } catch {
      // storage blocked: the pick lasts for this page
    }
    requestDraw()
  }

  function resize() {
    width = Math.max(1, stage!.clientWidth)
    height = Math.max(1, stage!.clientHeight)
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.setSize(width, height, false)
    const px = renderer.getDrawingBufferSize(new THREE.Vector2())
    target.dispose()
    target = new THREE.WebGLRenderTarget(px.x, px.y, { depthTexture: new THREE.DepthTexture(px.x, px.y) })
    edges.uniforms.tN!.value = target.texture
    edges.uniforms.tD!.value = target.depthTexture
    ;(edges.uniforms.texel!.value as THREE.Vector2).set(1 / px.x, 1 / px.y)
    marks!.setAttribute('viewBox', `0 0 ${String(width)} ${String(height)}`)
    if (ready) frameCamera()
  }

  /** Sets the camera's box. Flat views fit the part inside the sheet's margins; the axonometric fits it turning. */
  function frameCamera() {
    const aspect = width / height
    if (view === 'axo' || view === 'free') {
      Object.assign(cam, fitTurntable(turnRoom, aspect))
    } else {
      const fit = fitFlatView(viewExtents(view, size), width, height)
      const pxPerUnit = fit.pxPerMm * 1000 // the model is in metres
      cam.left = -fit.cx / pxPerUnit
      cam.right = (width - fit.cx) / pxPerUnit
      cam.top = fit.cy / pxPerUnit
      cam.bottom = -(height - fit.cy) / pxPerUnit
    }
    cam.updateProjectionMatrix()
    requestDraw()
  }

  function setView(v: View) {
    view = v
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
  }

  function setTurning(on: boolean) {
    turning = on
    turnButton!.textContent = on ? 'Pause' : 'Turn'
    if (on && view !== 'axo') setView('axo')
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

  function leaveDrawnView() {
    if (view === 'free') return
    view = 'free'
    for (const b of fig.querySelectorAll<HTMLButtonElement>('[data-view]')) b.setAttribute('aria-pressed', 'false')
    frameCamera()
  }

  function requestDraw() {
    if (!frame) frame = requestAnimationFrame(tick)
  }

  function tick(now: number) {
    frame = 0
    if (turning && visible) {
      if (last) turnBy((((now - last) / 1000) * 2 * Math.PI) / TURN_SECONDS)
      last = now
      frame = requestAnimationFrame(tick)
    } else {
      last = 0
    }
    draw()
  }

  function draw() {
    if (!ready) return
    scene.overrideMaterial = facing
    renderer.setRenderTarget(target)
    renderer.setClearColor(0x8080ff, 1)
    renderer.clear()
    renderer.render(scene, cam)
    scene.overrideMaterial = null
    renderer.setRenderTarget(null)
    renderer.setClearColor(0x000000, 0)
    renderer.clear()
    renderer.render(scene, cam)
    renderer.autoClear = false
    renderer.render(edgeScene, edgeCam)
    renderer.autoClear = true
    drawMarks()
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

  /** Red dimensions round a flat view's part, with 45° ticks, and a four-block scale bar at the bottom left. */
  function drawMarks() {
    marks!.replaceChildren()
    if (view === 'axo' || view === 'free') return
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
    const block = scaleBarBlock(pxPerMm, sx1 - sx0)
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
    mark('text', { class: 'dim-text', x: (sx0 + sx1) / 2, y: dy - 6, 'text-anchor': 'middle' }, mm(across))

    const dx = sx1 + 28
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
  }

  // The visitor's own turn stops the turntable and leaves the drawn view.
  controls.addEventListener('start', () => {
    setTurning(false)
    leaveDrawnView()
  })
  controls.addEventListener('change', requestDraw)
  canvas.addEventListener('keydown', (e) => {
    if (!ready || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return
    e.preventDefault()
    setTurning(false)
    leaveDrawnView()
    turnBy(((e.key === 'ArrowLeft' ? -1 : 1) * KEY_TURN_DEGREES * Math.PI) / 180)
    requestDraw()
  })
  for (const b of fig.querySelectorAll<HTMLButtonElement>('[data-view]')) {
    b.addEventListener('click', () => {
      const v = b.dataset.view as View
      if (!VIEWS.includes(v)) return
      setView(v)
      // the turntable belongs to the axonometric: a flat view stands still, and the axonometric turns again
      setTurning(v === 'axo' && !reduceMotion.matches)
    })
  }
  for (const b of fig.querySelectorAll<HTMLButtonElement>('[data-look]')) {
    b.addEventListener('click', () => {
      const l = b.dataset.look as Look
      if (LOOKS.includes(l)) setLook(l)
    })
  }
  turnButton.addEventListener('click', () => setTurning(!turning))
  reduceMotion.addEventListener('change', () => {
    if (reduceMotion.matches) setTurning(false)
  })
  dark.addEventListener('change', () => {
    readColours()
    requestDraw()
  })
  new ResizeObserver(() => resize()).observe(stage)
  // Turning stops while the viewer is scrolled out of sight, and picks up where it was.
  new IntersectionObserver((seen) => {
    visible = seen.some((s) => s.isIntersecting)
    if (visible) requestDraw()
  }).observe(fig)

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
        // Models made with `npm run model` carry smooth normals from the full-detail surface. For any other model
        // they are worked out here, so curved surfaces read as one surface and only real folds and outlines are inked.
        const geometry = o.geometry as THREE.BufferGeometry
        if (!geometry.getAttribute('normal')) geometry.computeVertexNormals()
      })
      scene.add(gltf.scene)
      gltf.scene.updateMatrixWorld(true)
      box.setFromObject(gltf.scene)
      box.getCenter(centre)
      radius = box.getBoundingSphere(new THREE.Sphere()).radius || 1
      turnRoom = measureTurn(gltf.scene)
      sun.position.copy(centre).add(new THREE.Vector3(-0.6, 1, 0.8).multiplyScalar(radius * 3))
      sun.target.position.copy(centre)
      ready = true
      note.hidden = true
      controlsCell.hidden = false
      const hint = document.createElement('span')
      hint.className = 'model-hint'
      // on a touch screen an up or down swipe scrolls the page, so only a sideways one turns the model
      hint.textContent = matchMedia('(pointer: coarse)').matches ? 'Swipe sideways to turn' : 'Drag to turn'
      stage.append(hint)
      setLook(look)
      setView('axo')
      setTurning(turnAtStart && !reduceMotion.matches)
      fig.dataset.ready = 'true'
    },
    undefined,
    () => {
      note.textContent = 'The 3D model didn’t load. Reload the page to try again.'
    },
  )
}
