import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { CSS2DObject, CSS2DRenderer } from 'three/examples/jsm/renderers/CSS2DRenderer.js'
import gsap from 'gsap'

export interface GraphNode {
  id: string
  label: string
  sublabel?: string
  color: string
  shape: 'box' | 'sphere' | 'cylinder' | 'cone' | 'torus' | 'octahedron' | 'capsule' | 'plane'
  position: [number, number, number]
  size?: [number, number, number]
  layer?: string
}

export interface GraphEdge {
  id: string
  from: string
  to: string
  label?: string
  style?: 'solid' | 'dashed' | 'flow'
  color?: string
}

export interface SceneOptions {
  labels?: boolean
  animations?: boolean
  background?: string
  ground?: boolean
  onSelect?: (id: string | null) => void
}

export function webglAvailable(): boolean {
  try {
    const c = document.createElement('canvas')
    return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')))
  } catch {
    return false
  }
}

interface NodeEntry {
  node: GraphNode
  group: THREE.Group
  mesh: THREE.Mesh
  material: THREE.MeshStandardMaterial
  label: CSS2DObject
}

interface Pulse {
  mesh: THREE.Mesh
  curve: THREE.Curve<THREE.Vector3>
  t: number
  speed: number
  loop: boolean
}

/**
 * Programmatic, config-driven 3D scene (no external models needed).
 * Used by the virtual office and by technical architecture models.
 */
export class SceneRenderer {
  readonly scene = new THREE.Scene()
  readonly camera: THREE.PerspectiveCamera
  private renderer: THREE.WebGLRenderer
  private labelRenderer: CSS2DRenderer
  private controls: OrbitControls
  private nodes = new Map<string, NodeEntry>()
  private edges = new Map<string, { edge: GraphEdge; line: THREE.Line; curve: THREE.Curve<THREE.Vector3>; label?: CSS2DObject }>()
  private pulses: Pulse[] = []
  private raycaster = new THREE.Raycaster()
  private pointer = new THREE.Vector2()
  private frame = 0
  private ro: ResizeObserver
  private opacity = 1
  private selected: string | null = null
  private tourTimer: number | undefined
  private failing = new Set<string>()
  private disposed = false
  private downAt = { x: 0, y: 0 }
  opts: Required<Omit<SceneOptions, 'onSelect'>> & Pick<SceneOptions, 'onSelect'>

  constructor(
    private container: HTMLElement,
    opts: SceneOptions = {},
  ) {
    this.opts = { labels: true, animations: true, background: '#0b1120', ground: true, ...opts }
    const w = container.clientWidth || 800
    const h = container.clientHeight || 500
    this.camera = new THREE.PerspectiveCamera(50, w / h, 0.1, 500)
    this.camera.position.set(0, 26, 34)
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'low-power' })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    this.renderer.setSize(w, h)
    this.renderer.setClearColor(this.opts.background)
    container.appendChild(this.renderer.domElement)
    this.renderer.domElement.setAttribute('data-testid', 'scene-canvas')
    this.labelRenderer = new CSS2DRenderer()
    this.labelRenderer.setSize(w, h)
    Object.assign(this.labelRenderer.domElement.style, { position: 'absolute', top: '0', left: '0', pointerEvents: 'none' })
    container.appendChild(this.labelRenderer.domElement)

    this.controls = new OrbitControls(this.camera, this.renderer.domElement)
    this.controls.enableDamping = true
    this.controls.maxPolarAngle = Math.PI * 0.49
    this.controls.minDistance = 4
    this.controls.maxDistance = 120
    // touch: one finger rotate, two fingers zoom+pan
    this.controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN }

    this.scene.add(new THREE.HemisphereLight(0xdbeafe, 0x0f172a, 1.6))
    const sun = new THREE.DirectionalLight(0xffffff, 1.6)
    sun.position.set(20, 40, 15)
    this.scene.add(sun)
    if (this.opts.ground) {
      const light = new THREE.Color(this.opts.background).getHSL({ h: 0, s: 0, l: 0 }).l > 0.5
      const ground = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshStandardMaterial({ color: light ? 0xf8fafc : 0x111827 }))
      ground.rotation.x = -Math.PI / 2
      ground.position.y = -0.01
      ground.name = 'ground'
      this.scene.add(ground)
      const grid = new THREE.GridHelper(200, 100, light ? 0xe2e8f0 : 0x1e293b, light ? 0xe2e8f0 : 0x1e293b)
      this.scene.add(grid)
    }

    this.renderer.domElement.addEventListener('pointerdown', this.onDown)
    this.renderer.domElement.addEventListener('pointerup', this.onUp)
    this.ro = new ResizeObserver(() => this.resize())
    this.ro.observe(container)
    this.loop()
  }

  /* ---------------- graph ---------------- */

  get selectedId() {
    return this.selected
  }

  setGraph(nodes: GraphNode[], edges: GraphEdge[]) {
    for (const e of this.nodes.values()) {
      this.scene.remove(e.group)
      e.label.element.remove()
    }
    for (const e of this.edges.values()) {
      this.scene.remove(e.line)
      e.label?.element.remove()
    }
    this.nodes.clear()
    this.edges.clear()
    for (const n of nodes) this.addNode(n)
    for (const e of edges) this.addEdge(e)
    this.applyOpacity()
    this.resetView()
  }

  private geometry(n: GraphNode): THREE.BufferGeometry {
    const [x, y, z] = n.size ?? [2, 2, 2]
    switch (n.shape) {
      case 'sphere':
        return new THREE.SphereGeometry(x / 2, 24, 16)
      case 'cylinder':
        return new THREE.CylinderGeometry(x / 2, x / 2, y, 24)
      case 'cone':
        return new THREE.ConeGeometry(x / 2, y, 24)
      case 'torus':
        return new THREE.TorusGeometry(x / 2, Math.max(0.15, z / 6), 12, 32)
      case 'octahedron':
        return new THREE.OctahedronGeometry(x / 2)
      case 'capsule':
        return new THREE.CapsuleGeometry(x / 3, y / 2, 6, 16)
      case 'plane':
        return new THREE.BoxGeometry(x, 0.15, z)
      default:
        return new THREE.BoxGeometry(x, y, z)
    }
  }

  private addNode(n: GraphNode) {
    const group = new THREE.Group()
    group.position.set(...n.position)
    const material = new THREE.MeshStandardMaterial({ color: n.color, roughness: 0.55, metalness: 0.1, transparent: true })
    const mesh = new THREE.Mesh(this.geometry(n), material)
    const h = n.size?.[1] ?? 2
    if (n.shape === 'box' || n.shape === 'cylinder' || n.shape === 'cone' || n.shape === 'plane') mesh.position.y = n.shape === 'plane' ? 0.08 : h / 2
    mesh.userData.nodeId = n.id
    group.add(mesh)
    if (n.shape === 'box' && h > 2) {
      // windows strip for buildings
      const win = new THREE.Mesh(
        new THREE.BoxGeometry((n.size?.[0] ?? 2) * 1.01, 0.18, (n.size?.[2] ?? 2) * 1.01),
        new THREE.MeshBasicMaterial({ color: 0xfef9c3, transparent: true, opacity: 0.5 }),
      )
      for (let y = 1; y < h; y += 1.2) {
        const w = win.clone()
        w.position.y = y
        w.userData.nodeId = n.id
        group.add(w)
      }
    }
    const div = document.createElement('div')
    div.className = 'scene-label'
    div.textContent = n.label
    if (n.sublabel) {
      const s = document.createElement('small')
      s.textContent = n.sublabel
      div.appendChild(s)
    }
    const label = new CSS2DObject(div)
    label.position.set(0, (n.shape === 'sphere' || n.shape === 'octahedron' || n.shape === 'torus' ? (n.size?.[0] ?? 2) / 2 : h) + 0.8, 0)
    label.visible = this.opts.labels
    group.add(label)
    group.userData.layer = n.layer
    this.scene.add(group)
    this.nodes.set(n.id, { node: n, group, mesh, material, label })
  }

  private center(id: string) {
    const e = this.nodes.get(id)!
    const p = e.group.position.clone()
    const h = e.node.size?.[1] ?? 2
    if (e.node.shape === 'box' || e.node.shape === 'cylinder' || e.node.shape === 'cone') p.y += h / 2
    return p
  }

  private addEdge(e: GraphEdge) {
    if (!this.nodes.has(e.from) || !this.nodes.has(e.to)) return
    const a = this.center(e.from)
    const b = this.center(e.to)
    const mid = a.clone().lerp(b, 0.5)
    mid.y += Math.max(1.5, a.distanceTo(b) * 0.18)
    const curve = new THREE.QuadraticBezierCurve3(a, mid, b)
    const geo = new THREE.BufferGeometry().setFromPoints(curve.getPoints(40))
    const color = new THREE.Color(e.color ?? '#38bdf8')
    const mat =
      e.style === 'dashed'
        ? new THREE.LineDashedMaterial({ color, dashSize: 0.5, gapSize: 0.3, transparent: true })
        : new THREE.LineBasicMaterial({ color, transparent: true })
    const line = new THREE.Line(geo, mat)
    if (e.style === 'dashed') line.computeLineDistances()
    this.scene.add(line)
    let label: CSS2DObject | undefined
    if (e.label) {
      const div = document.createElement('div')
      div.className = 'scene-edge-label'
      div.textContent = e.label
      label = new CSS2DObject(div)
      label.position.copy(curve.getPoint(0.5))
      label.visible = this.opts.labels
      this.scene.add(label)
    }
    this.edges.set(e.id, { edge: e, line, curve, label })
    if (e.style === 'flow' && this.opts.animations) this.spawnPulse(curve, e.color ?? '#38bdf8', true)
  }

  /* ---------------- interaction ---------------- */

  private onDown = (ev: PointerEvent) => {
    this.downAt = { x: ev.clientX, y: ev.clientY }
  }

  private onUp = (ev: PointerEvent) => {
    if (Math.hypot(ev.clientX - this.downAt.x, ev.clientY - this.downAt.y) > 6) return // drag, not click
    const rect = this.renderer.domElement.getBoundingClientRect()
    this.pointer.set(((ev.clientX - rect.left) / rect.width) * 2 - 1, -((ev.clientY - rect.top) / rect.height) * 2 + 1)
    this.raycaster.setFromCamera(this.pointer, this.camera)
    const meshes = [...this.nodes.values()].filter((n) => n.group.visible).flatMap((n) => n.group.children.filter((c) => c instanceof THREE.Mesh))
    const hit = this.raycaster.intersectObjects(meshes, false)[0]
    const id = (hit?.object.userData.nodeId as string | undefined) ?? null
    this.select(id)
    this.opts.onSelect?.(id)
  }

  /** programmatic click — used by tests and by the 2D fallback list */
  select(id: string | null) {
    this.selected = id
    for (const [nid, e] of this.nodes) {
      e.material.emissive = new THREE.Color(nid === id ? 0x334155 : 0x000000)
      e.label.element.classList.toggle('selected', nid === id)
    }
  }

  focus(id: string, durationMs = 1200) {
    const e = this.nodes.get(id)
    if (!e) return
    const target = this.center(id)
    const dist = Math.max(8, (e.node.size?.[0] ?? 2) * 4)
    const pos = target.clone().add(new THREE.Vector3(dist * 0.6, dist * 0.7, dist))
    if (!this.opts.animations) {
      this.camera.position.copy(pos)
      this.controls.target.copy(target)
      return
    }
    gsap.to(this.camera.position, { x: pos.x, y: pos.y, z: pos.z, duration: durationMs / 1000, ease: 'power2.inOut' })
    gsap.to(this.controls.target, { x: target.x, y: target.y, z: target.z, duration: durationMs / 1000, ease: 'power2.inOut' })
    this.select(id)
  }

  resetView() {
    const box = new THREE.Box3()
    for (const e of this.nodes.values()) box.expandByObject(e.group)
    const size = box.getSize(new THREE.Vector3()).length() || 20
    const c = box.getCenter(new THREE.Vector3())
    this.controls.target.copy(c)
    this.camera.position.set(c.x, c.y + size * 0.5, c.z + size * 0.62)
  }

  tour(ids: string[], stepMs = 4000, onStep?: (id: string) => void) {
    this.stopTour()
    let i = 0
    const step = () => {
      if (this.disposed) return
      const id = ids[i % ids.length]
      this.focus(id)
      onStep?.(id)
      i++
      this.tourTimer = window.setTimeout(step, stepMs)
    }
    step()
  }
  stopTour() {
    window.clearTimeout(this.tourTimer)
    this.tourTimer = undefined
  }

  /* ---------------- appearance ---------------- */

  setOpacity(v: number) {
    this.opacity = v
    this.applyOpacity()
  }
  private applyOpacity() {
    for (const e of this.nodes.values()) {
      e.material.opacity = this.failing.has(e.node.id) ? 1 : this.opacity
      e.material.depthWrite = this.opacity > 0.95
    }
  }
  setLabels(v: boolean) {
    this.opts.labels = v
    for (const e of this.nodes.values()) e.label.visible = v
    for (const e of this.edges.values()) if (e.label) e.label.visible = v
  }
  setAnimations(v: boolean) {
    this.opts.animations = v
    if (!v) {
      this.clearPulses()
      this.stopTour()
    } else {
      for (const e of this.edges.values()) if (e.edge.style === 'flow') this.spawnPulse(e.curve, e.edge.color ?? '#38bdf8', true)
    }
  }
  setLayerVisible(layer: string, visible: boolean) {
    for (const e of this.nodes.values()) if (e.node.layer === layer) e.group.visible = visible
    for (const e of this.edges.values()) {
      const a = this.nodes.get(e.edge.from)?.group.visible
      const b = this.nodes.get(e.edge.to)?.group.visible
      e.line.visible = !!(a && b)
      if (e.label) e.label.visible = !!(a && b) && this.opts.labels
    }
  }
  highlight(ids: string[]) {
    const set = new Set(ids)
    for (const [id, e] of this.nodes) e.material.opacity = set.size === 0 || set.has(id) ? this.opacity : 0.15
  }

  /* ---------------- animations ---------------- */

  private spawnPulse(curve: THREE.Curve<THREE.Vector3>, color: string, loop: boolean, speed = 0.35) {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 8), new THREE.MeshBasicMaterial({ color }))
    this.scene.add(mesh)
    this.pulses.push({ mesh, curve, t: Math.random(), speed, loop })
  }
  private clearPulses() {
    for (const p of this.pulses) this.scene.remove(p.mesh)
    this.pulses = []
  }

  /** Animate a packet along a node path (data flow / request flow). Resolves when finished. */
  async playFlow(path: string[], color = '#facc15', onHop?: (id: string, i: number) => void, hopMs = 1400): Promise<void> {
    for (let i = 0; i < path.length; i++) {
      if (this.disposed) return
      onHop?.(path[i], i)
      this.select(path[i])
      if (i === path.length - 1) break
      if (!this.nodes.has(path[i]) || !this.nodes.has(path[i + 1])) continue
      const a = this.center(path[i])
      const b = this.center(path[i + 1])
      const mid = a.clone().lerp(b, 0.5)
      mid.y += Math.max(1.5, a.distanceTo(b) * 0.18)
      const curve = new THREE.QuadraticBezierCurve3(a, mid, b)
      if (this.opts.animations) {
        const pulse: Pulse = { mesh: new THREE.Mesh(new THREE.SphereGeometry(0.35, 14, 10), new THREE.MeshBasicMaterial({ color })), curve, t: 0, speed: 1000 / hopMs, loop: false }
        this.scene.add(pulse.mesh)
        this.pulses.push(pulse)
      }
      await new Promise((r) => setTimeout(r, hopMs))
    }
  }

  /** Mark a node as failed (red, pulsing) to simulate an outage. */
  setFailure(id: string, failed: boolean) {
    const e = this.nodes.get(id)
    if (!e) return
    if (failed) {
      this.failing.add(id)
      e.material.color.set('#ef4444')
      e.label.element.classList.add('failed')
    } else {
      this.failing.delete(id)
      e.material.color.set(e.node.color)
      e.label.element.classList.remove('failed')
      e.group.scale.set(1, 1, 1)
    }
    this.applyOpacity()
  }
  clearFailures() {
    for (const id of [...this.failing]) this.setFailure(id, false)
  }

  /* ---------------- lifecycle ---------------- */

  private resize() {
    const w = this.container.clientWidth
    const h = this.container.clientHeight
    if (!w || !h) return
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    this.renderer.setSize(w, h)
    this.labelRenderer.setSize(w, h)
  }

  private clock = new THREE.Clock()
  private loop = () => {
    if (this.disposed) return
    this.frame = requestAnimationFrame(this.loop)
    const dt = this.clock.getDelta()
    this.controls.update()
    if (this.opts.animations) {
      this.pulses = this.pulses.filter((p) => {
        p.t += dt * p.speed
        if (p.t > 1) {
          if (!p.loop) {
            this.scene.remove(p.mesh)
            return false
          }
          p.t = 0
        }
        p.mesh.position.copy(p.curve.getPoint(p.t))
        return true
      })
      const s = 1 + Math.sin(performance.now() / 180) * 0.06
      for (const id of this.failing) this.nodes.get(id)?.group.scale.set(s, s, s)
    }
    this.renderer.render(this.scene, this.camera)
    this.labelRenderer.render(this.scene, this.camera)
  }

  dispose() {
    this.disposed = true
    this.stopTour()
    cancelAnimationFrame(this.frame)
    this.ro.disconnect()
    this.renderer.domElement.removeEventListener('pointerdown', this.onDown)
    this.renderer.domElement.removeEventListener('pointerup', this.onUp)
    this.controls.dispose()
    this.scene.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.geometry.dispose()
        const m = o.material as THREE.Material | THREE.Material[]
        if (Array.isArray(m)) m.forEach((x) => x.dispose())
        else m.dispose()
      }
    })
    this.renderer.dispose()
    this.renderer.domElement.remove()
    this.labelRenderer.domElement.remove()
  }
}
