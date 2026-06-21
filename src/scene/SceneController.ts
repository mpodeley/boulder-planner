import * as THREE from 'three'
import { useStore } from '../store/projectStore'
import {
  LIMB_JOINT,
  pixelsPerMeter,
  type Contact,
  type JointName,
  type Limb,
  type Move,
  type Pose,
} from '../core/types'
import { Avatar, DRAW_BONES } from '../avatar/skeleton'
import { step } from '../physics/solver'
import { centerOfMass, evaluateBalance, type ContactPoint } from '../physics/centerOfMass'
import { HOLD_COLORS } from './holdColors'

export interface BalanceInfo {
  score: number
  barnDoor: boolean
  withinBase: boolean
  contactCount: number
  frictionFactor: number
  leverArmM: number
}

const LIMB_OF_JOINT: Partial<Record<JointName, Limb>> = {
  wristL: 'LH',
  wristR: 'RH',
  ankleL: 'LF',
  ankleR: 'RF',
}

export class SceneController {
  private renderer: THREE.WebGLRenderer
  private scene = new THREE.Scene()
  private camera: THREE.OrthographicCamera
  private raycaster = new THREE.Raycaster()

  private cam = { x: 400, y: 450, zoom: 1 }
  private baseHeight = 1000

  private avatar!: Avatar
  private ppm = 100
  private jointMeshes = new Map<JointName, THREE.Mesh>()
  private bonesGeo = new THREE.BufferGeometry()
  private bonesLine: THREE.LineSegments
  private comMarker: THREE.Mesh
  private supportLine: THREE.Line

  private bgMesh: THREE.Mesh | null = null
  private holdMeshes = new Map<string, THREE.Mesh>()
  private holdGroup = new THREE.Group()

  private scaleLine: THREE.Line
  private scaleDots: THREE.Group

  private dragging: JointName | null = null
  private scaleNext: 'p1' | 'p2' = 'p1'
  private panning = false
  private lastPointer = { x: 0, y: 0 }
  private raf = 0
  private unsub: () => void
  private disposed = false

  // sync de contactos: jointName -> holdId actualmente fijado
  private pinnedContacts = new Map<JointName, string>()

  onBalance?: (info: BalanceInfo) => void
  paused = false

  private container: HTMLElement

  constructor(container: HTMLElement) {
    this.container = container
    this.renderer = new THREE.WebGLRenderer({ antialias: true })
    this.renderer.setPixelRatio(window.devicePixelRatio)
    this.renderer.setClearColor(0x1a1d23, 1)
    container.appendChild(this.renderer.domElement)

    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -100, 100)
    this.camera.position.z = 10 // delante de las capas (z = 0..3)

    // capas de avatar
    this.bonesLine = new THREE.LineSegments(
      this.bonesGeo,
      new THREE.LineBasicMaterial({ color: 0xe8eef7 }),
    )
    this.bonesLine.position.z = 2
    this.scene.add(this.bonesLine)

    this.comMarker = new THREE.Mesh(
      new THREE.CircleGeometry(1, 24),
      new THREE.MeshBasicMaterial({ color: 0xffd23f }),
    )
    this.comMarker.position.z = 3
    this.scene.add(this.comMarker)

    this.supportLine = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]),
      new THREE.LineBasicMaterial({ color: 0x35d0d0 }),
    )
    this.supportLine.position.z = 3
    this.scene.add(this.supportLine)

    this.scene.add(this.holdGroup)

    this.scaleLine = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]),
      new THREE.LineBasicMaterial({ color: 0xff4fd8 }),
    )
    this.scaleLine.position.z = 2
    this.scene.add(this.scaleLine)
    this.scaleDots = new THREE.Group()
    this.scene.add(this.scaleDots)

    this.rebuildAvatar()
    this.attachEvents()
    this.resize()

    // primer sync + suscripción a cambios del store
    this.syncFromStore()
    this.unsub = useStore.subscribe(() => this.syncFromStore())

    this.loop()
  }

  // ---- avatar -------------------------------------------------------------
  private rebuildAvatar(): void {
    const { project } = useStore.getState()
    this.ppm = pixelsPerMeter(project.scale)
    this.avatar = new Avatar(project.skeleton, this.ppm)
    const root = {
      x: (project.imageWidth || 800) / 2,
      y: (project.imageHeight || 1000) * 0.45,
    }
    this.avatar.resetTo(root)

    // (re)crear meshes de articulaciones
    for (const m of this.jointMeshes.values()) this.scene.remove(m)
    this.jointMeshes.clear()
    const r = 0.018 * project.skeleton.heightM * this.ppm
    for (const j of Object.keys(this.avatar.particles) as JointName[]) {
      const isLimb = j in LIMB_OF_JOINT
      const mesh = new THREE.Mesh(
        new THREE.CircleGeometry(isLimb ? r * 1.5 : r, 20),
        new THREE.MeshBasicMaterial({ color: isLimb ? 0xff9a3c : 0x6cb2ff }),
      )
      mesh.position.z = 2.5
      mesh.userData.joint = j
      this.scene.add(mesh)
      this.jointMeshes.set(j, mesh)
    }
    this.comMarker.scale.setScalar(r * 1.2)
    this.pinnedContacts.clear()
  }

  resetAvatar(): void {
    const { project } = useStore.getState()
    this.avatar.resetTo({
      x: (project.imageWidth || 800) / 2,
      y: (project.imageHeight || 1000) * 0.45,
    })
    useStore.getState().clearContacts()
  }

  // ---- sync desde el store ------------------------------------------------
  private syncFromStore(): void {
    const { project, draftContacts } = useStore.getState()

    // rebuild avatar si cambió escala o config (cambio de tamaño)
    const ppmNow = pixelsPerMeter(project.scale)
    if (Math.abs(ppmNow - this.ppm) > 1e-6) {
      this.rebuildAvatar()
    }

    this.syncBackground(project.imageDataUrl, project.imageWidth, project.imageHeight)
    this.syncHolds()
    this.syncScale()
    this.syncContacts(draftContacts)
  }

  private syncBackground(dataUrl: string | null, w: number, h: number): void {
    const want = dataUrl ?? ''
    if (this.bgMesh && this.bgMesh.userData.src === want) return
    if (this.bgMesh) {
      this.scene.remove(this.bgMesh)
      this.bgMesh = null
    }
    if (!dataUrl) return
    new THREE.TextureLoader().load(dataUrl, (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace
      const mesh = new THREE.Mesh(
        new THREE.PlaneGeometry(w, h),
        new THREE.MeshBasicMaterial({ map: tex }),
      )
      mesh.position.set(w / 2, h / 2, 0)
      mesh.userData.src = want
      this.scene.add(mesh)
      this.bgMesh = mesh
      // recentrar cámara sobre la imagen la primera vez
      this.baseHeight = h
      this.cam = { x: w / 2, y: h / 2, zoom: 1 }
      this.resize()
    })
  }

  private syncHolds(): void {
    const { project } = useStore.getState()
    const seen = new Set<string>()
    const r = 0.04 * this.ppm + 4
    for (const hold of project.holds) {
      seen.add(hold.id)
      let mesh = this.holdMeshes.get(hold.id)
      if (!mesh) {
        mesh = new THREE.Mesh(
          new THREE.RingGeometry(r * 0.7, r, 24),
          new THREE.MeshBasicMaterial({ color: HOLD_COLORS[hold.type] }),
        )
        mesh.position.z = 1
        mesh.userData.holdId = hold.id
        this.holdGroup.add(mesh)
        this.holdMeshes.set(hold.id, mesh)
      }
      mesh.position.x = hold.pos.x
      mesh.position.y = hold.pos.y
      ;(mesh.material as THREE.MeshBasicMaterial).color.set(HOLD_COLORS[hold.type])
    }
    for (const [id, mesh] of [...this.holdMeshes]) {
      if (!seen.has(id)) {
        this.holdGroup.remove(mesh)
        this.holdMeshes.delete(id)
      }
    }
  }

  private syncScale(): void {
    const { scale } = useStore.getState().project
    for (const d of [...this.scaleDots.children]) this.scaleDots.remove(d)
    const pts: THREE.Vector3[] = []
    const addDot = (p: { x: number; y: number }) => {
      const dot = new THREE.Mesh(
        new THREE.CircleGeometry(0.03 * this.ppm + 3, 16),
        new THREE.MeshBasicMaterial({ color: 0xff4fd8 }),
      )
      dot.position.set(p.x, p.y, 2.1)
      this.scaleDots.add(dot)
      pts.push(new THREE.Vector3(p.x, p.y, 2))
    }
    if (scale.p1) addDot(scale.p1)
    if (scale.p2) addDot(scale.p2)
    if (pts.length === 2) this.scaleLine.geometry.setFromPoints(pts)
    else this.scaleLine.geometry.setFromPoints([new THREE.Vector3(), new THREE.Vector3()])
  }

  // pin/unpin de extremidades según contactos
  private syncContacts(contacts: Contact[]): void {
    const byJoint = new Map<JointName, string>()
    for (const c of contacts) byJoint.set(LIMB_JOINT[c.limb], c.holdId)

    const holds = useStore.getState().project.holds
    // soltar contactos que ya no están
    for (const [j] of [...this.pinnedContacts]) {
      if (!byJoint.has(j) && this.dragging !== j) {
        this.avatar.unpinJoint(j)
        this.pinnedContacts.delete(j)
      }
    }
    // fijar/actualizar contactos vigentes
    for (const [j, holdId] of byJoint) {
      const hold = holds.find((h) => h.id === holdId)
      if (!hold) continue
      this.avatar.pinJoint(j, hold.pos)
      this.pinnedContacts.set(j, holdId)
    }
  }

  // ---- tomas --------------------------------------------------------------
  capturePose(): Pick<Move, 'pose' | 'com' | 'balance' | 'barnDoor' | 'contacts'> {
    const { draftContacts } = useStore.getState()
    const com = centerOfMass(this.avatar.body.particles)
    const bal = evaluateBalance(com, this.contactPoints(draftContacts), this.ppm)
    return {
      pose: this.avatar.getPose(),
      com,
      balance: bal.score,
      barnDoor: bal.barnDoor,
      contacts: draftContacts.map((c) => ({ ...c })),
    }
  }

  loadMove(move: Move): void {
    useStore.setState({ draftContacts: move.contacts.map((c) => ({ ...c })) })
    this.avatar.setPose(move.pose)
    this.syncContacts(move.contacts)
  }

  // aplica una pose interpolada sin tocar el store (para el replay)
  applyPose(pose: Pose): void {
    this.avatar.setPose(pose)
  }

  private contactPoints(contacts: Contact[]): ContactPoint[] {
    const holds = useStore.getState().project.holds
    const out: ContactPoint[] = []
    for (const c of contacts) {
      const hold = holds.find((h) => h.id === c.holdId)
      if (hold) out.push({ pos: hold.pos, limb: c.limb, type: hold.type })
    }
    return out
  }

  // ---- loop ---------------------------------------------------------------
  private loop = (): void => {
    if (this.disposed) return
    this.raf = requestAnimationFrame(this.loop)

    // La física solo corre si hay algún anclaje (extremidad en hold o
    // articulación arrastrada). Sin apoyos no tiene sentido aplicar gravedad:
    // el avatar mantiene su pose en vez de caer fuera de pantalla.
    const anyPinned = this.avatar.body.particles.some((p) => p.pinned)
    if (!this.paused && anyPinned) {
      const gravity = { x: 0, y: -9.81 * this.ppm }
      const opts = { gravity, dt: 1 / 60, damping: 0.96, iterations: 14 }
      // 2 subpasos por frame para estabilidad
      step(this.avatar.body, opts)
      step(this.avatar.body, opts)
    }

    this.updateAvatarVisuals()
    this.renderer.render(this.scene, this.camera)
  }

  private updateAvatarVisuals(): void {
    // huesos
    const pts: number[] = []
    for (const [a, b] of DRAW_BONES) {
      const pa = this.avatar.particles[a].pos
      const pb = this.avatar.particles[b].pos
      pts.push(pa.x, pa.y, 0, pb.x, pb.y, 0)
    }
    this.bonesGeo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3))
    this.bonesGeo.attributes.position.needsUpdate = true

    // articulaciones
    for (const [j, mesh] of this.jointMeshes) {
      const p = this.avatar.particles[j].pos
      mesh.position.x = p.x
      mesh.position.y = p.y
      const pinned = this.avatar.particles[j].pinned
      const mat = mesh.material as THREE.MeshBasicMaterial
      if (pinned) mat.color.set(0x49e06b)
      else if (j in LIMB_OF_JOINT) mat.color.set(0xff9a3c)
      else mat.color.set(0x6cb2ff)
    }

    // centro de masa + base de apoyo
    const com = centerOfMass(this.avatar.body.particles)
    this.comMarker.position.x = com.x
    this.comMarker.position.y = com.y
    const { draftContacts } = useStore.getState()
    const cps = this.contactPoints(draftContacts)
    const bal = evaluateBalance(com, cps, this.ppm)
    if (cps.length > 0) {
      this.supportLine.visible = true
      this.supportLine.geometry.setFromPoints([
        new THREE.Vector3(bal.supportMin, com.y, 0),
        new THREE.Vector3(bal.supportMax, com.y, 0),
      ])
    } else {
      this.supportLine.visible = false
    }
    const comMat = this.comMarker.material as THREE.MeshBasicMaterial
    comMat.color.set(bal.withinBase && !bal.barnDoor ? 0x49e06b : 0xff5a5a)

    // emitir solo cuando algo cambia, para no re-renderizar React cada frame
    const info: BalanceInfo = {
      score: bal.score,
      barnDoor: bal.barnDoor,
      withinBase: bal.withinBase,
      contactCount: cps.length,
      frictionFactor: bal.frictionFactor,
      leverArmM: bal.leverArmM,
    }
    if (
      !this.lastBalance ||
      info.score !== this.lastBalance.score ||
      info.barnDoor !== this.lastBalance.barnDoor ||
      info.withinBase !== this.lastBalance.withinBase ||
      info.contactCount !== this.lastBalance.contactCount ||
      info.frictionFactor !== this.lastBalance.frictionFactor
    ) {
      this.lastBalance = info
      this.onBalance?.(info)
    }
  }

  private lastBalance: BalanceInfo | null = null

  // ---- cámara y resize ----------------------------------------------------
  resize = (): void => {
    const w = this.container.clientWidth || 1
    const h = this.container.clientHeight || 1
    this.renderer.setSize(w, h)
    this.updateProjection()
  }

  private updateProjection(): void {
    const w = this.container.clientWidth || 1
    const h = this.container.clientHeight || 1
    const aspect = w / h
    const vh = this.baseHeight / this.cam.zoom
    const vw = vh * aspect
    this.camera.left = this.cam.x - vw / 2
    this.camera.right = this.cam.x + vw / 2
    this.camera.top = this.cam.y + vh / 2
    this.camera.bottom = this.cam.y - vh / 2
    this.camera.updateProjectionMatrix()
  }

  private viewSize(): { vw: number; vh: number } {
    const w = this.container.clientWidth || 1
    const h = this.container.clientHeight || 1
    const vh = this.baseHeight / this.cam.zoom
    return { vw: vh * (w / h), vh }
  }

  private screenToWorld(clientX: number, clientY: number): { x: number; y: number } {
    const rect = this.renderer.domElement.getBoundingClientRect()
    const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1
    const ndcY = -(((clientY - rect.top) / rect.height) * 2 - 1)
    const { vw, vh } = this.viewSize()
    return { x: this.cam.x + (ndcX * vw) / 2, y: this.cam.y + (ndcY * vh) / 2 }
  }

  private ndc(clientX: number, clientY: number): THREE.Vector2 {
    const rect = this.renderer.domElement.getBoundingClientRect()
    return new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -(((clientY - rect.top) / rect.height) * 2 - 1),
    )
  }

  // ---- eventos ------------------------------------------------------------
  private attachEvents(): void {
    const el = this.renderer.domElement
    el.addEventListener('pointerdown', this.onPointerDown)
    el.addEventListener('pointermove', this.onPointerMove)
    window.addEventListener('pointerup', this.onPointerUp)
    el.addEventListener('wheel', this.onWheel, { passive: false })
    el.addEventListener('contextmenu', (e) => e.preventDefault())
    window.addEventListener('resize', this.resize)
  }

  private pickJoint(clientX: number, clientY: number): JointName | null {
    this.raycaster.setFromCamera(this.ndc(clientX, clientY), this.camera)
    const hits = this.raycaster.intersectObjects([...this.jointMeshes.values()])
    return hits.length ? (hits[0].object.userData.joint as JointName) : null
  }

  private pickHold(clientX: number, clientY: number): string | null {
    this.raycaster.setFromCamera(this.ndc(clientX, clientY), this.camera)
    const hits = this.raycaster.intersectObjects([...this.holdMeshes.values()])
    return hits.length ? (hits[0].object.userData.holdId as string) : null
  }

  private onPointerDown = (e: PointerEvent): void => {
    this.lastPointer = { x: e.clientX, y: e.clientY }
    // botón medio/derecho => pan en cualquier herramienta
    if (e.button === 1 || e.button === 2) {
      this.panning = true
      return
    }
    const tool = useStore.getState().tool
    const world = this.screenToWorld(e.clientX, e.clientY)

    if (tool === 'pan') {
      this.panning = true
      return
    }
    if (tool === 'pose') {
      const j = this.pickJoint(e.clientX, e.clientY)
      if (j) {
        this.dragging = j
        this.avatar.pinJoint(j, world)
        return
      }
      this.panning = true
      return
    }
    if (tool === 'hold') {
      const existing = this.pickHold(e.clientX, e.clientY)
      if (existing) {
        useStore.getState().selectHold(existing)
      } else {
        const id = useStore.getState().addHold(world, useStore.getState().newHoldType)
        useStore.getState().selectHold(id)
      }
      return
    }
    if (tool === 'scale') {
      // el primer click coloca p1 (y limpia p2); el segundo coloca p2
      if (this.scaleNext === 'p1') {
        useStore.getState().setScalePoint('p1', world)
        useStore.getState().setScalePoint('p2', null)
        this.scaleNext = 'p2'
      } else {
        useStore.getState().setScalePoint('p2', world)
        this.scaleNext = 'p1'
      }
      return
    }
  }

  private onPointerMove = (e: PointerEvent): void => {
    const dx = e.clientX - this.lastPointer.x
    const dy = e.clientY - this.lastPointer.y
    this.lastPointer = { x: e.clientX, y: e.clientY }

    if (this.panning) {
      const { vw, vh } = this.viewSize()
      const w = this.container.clientWidth || 1
      const h = this.container.clientHeight || 1
      this.cam.x -= (dx / w) * vw
      this.cam.y += (dy / h) * vh
      this.updateProjection()
      return
    }
    if (this.dragging) {
      const world = this.screenToWorld(e.clientX, e.clientY)
      this.avatar.pinJoint(this.dragging, world)
    }
  }

  private onPointerUp = (e: PointerEvent): void => {
    if (this.dragging) {
      const j = this.dragging
      this.dragging = null
      const limb = LIMB_OF_JOINT[j]
      if (limb) {
        // si soltó cerca de un hold => contacto; si no => libre
        const holdId = this.pickHold(e.clientX, e.clientY)
        if (holdId) {
          useStore.getState().setContact(limb, holdId)
        } else {
          this.avatar.unpinJoint(j)
          useStore.getState().setContact(limb, null)
        }
      } else {
        // articulación no-extremidad: queda libre y la física relaja
        this.avatar.unpinJoint(j)
      }
    }
    this.panning = false
  }

  private onWheel = (e: WheelEvent): void => {
    e.preventDefault()
    const before = this.screenToWorld(e.clientX, e.clientY)
    const factor = Math.exp(-e.deltaY * 0.0015)
    this.cam.zoom = Math.max(0.1, Math.min(20, this.cam.zoom * factor))
    this.updateProjection()
    const after = this.screenToWorld(e.clientX, e.clientY)
    // mantener el punto bajo el cursor fijo
    this.cam.x += before.x - after.x
    this.cam.y += before.y - after.y
    this.updateProjection()
  }

  dispose(): void {
    this.disposed = true
    cancelAnimationFrame(this.raf)
    this.unsub()
    const el = this.renderer.domElement
    el.removeEventListener('pointerdown', this.onPointerDown)
    el.removeEventListener('pointermove', this.onPointerMove)
    window.removeEventListener('pointerup', this.onPointerUp)
    el.removeEventListener('wheel', this.onWheel)
    window.removeEventListener('resize', this.resize)
    this.renderer.dispose()
    el.remove()
  }
}
