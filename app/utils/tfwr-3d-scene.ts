/**
 * Framework-free three.js scene for the TFWR map: board tiles, entity
 * sprites, the drone, the replay trail and a fixed-angle camera with pan
 * (pointer drag) and zoom (wheel / buttons). Rotation is deliberately not
 * supported; the camera always looks at the board from the same direction.
 *
 * Rendering is on demand: every mutation calls render(), so an idle map costs
 * no frames. The class owns all input listeners; consumers get notified
 * through `onCameraChange` and can query cells/positions with `cellAt` and
 * `project` (e.g. for tooltips and HTML marker overlays).
 */
import * as THREE from 'three'
import { entityTexture, groundTexture } from '~/utils/tfwr-tiles'

export interface Tfwr3DBoardCell {
  ground?: string | null
  entity?: string | null
  [key: string]: unknown
}

export interface Tfwr3DSceneOptions {
  /** Called after every camera move/zoom so consumers can resync overlays. */
  onCameraChange?: () => void
}

export interface Tfwr3DPoint {
  x: number
  y: number
}

/** Camera looks down at this elevation; orientation never changes (no rotate). */
const ELEVATION = (45 * Math.PI) / 180
const VIEW_DIR = new THREE.Vector3(0, Math.sin(ELEVATION), Math.cos(ELEVATION))
const FOV = 45
/** Zoom bounds mirror the 2D map's usePanZoom (0.4x .. 8x). */
const MIN_ZOOM = 0.4
const MAX_ZOOM = 8
const TILE_SIZE = 0.98
const TILE_HEIGHT = 0.24
const TILE_GAP_COLOR = 0x1f2937
const BACKGROUND_COLOR = 0x030711
const DRONE_RING_COLOR = 0xfacc15
const TRAIL_COLOR = 0xffffff
const TRAIL_Y = 0.15
const ENTITY_SCALE = 0.85
const DRONE_SPRITE_SCALE = 0.9

export class Tfwr3DScene {
  private canvas: HTMLCanvasElement
  private options: Tfwr3DSceneOptions
  private renderer: THREE.WebGLRenderer
  private scene = new THREE.Scene()
  private camera: THREE.PerspectiveCamera
  private raycaster = new THREE.Raycaster()

  private width = 0
  private height = 0
  private boardSize = 0
  /** Ground point the camera orbits around; panning moves it, never rotates. */
  private target = new THREE.Vector3(0, 0, 0)
  private zoom = 1
  /** Camera distance at 100% zoom; whole board fits, whatever the aspect. */
  private fitDist = 1

  private tileGeometry: THREE.BoxGeometry | null = null
  private tileMeshes: THREE.InstancedMesh[] = []
  private tileMaterials = new Map<string, THREE.Material>()
  private entitySprites = new Map<string, THREE.Sprite>()
  private entityMaterials = new Map<string, THREE.SpriteMaterial>()
  private textureCache = new Map<string, THREE.Texture>()
  private textureLoader = new THREE.TextureLoader()

  private droneSprite: THREE.Sprite | null = null
  private droneRing: THREE.Mesh | null = null
  private trailLine: THREE.Line | null = null

  private resizeObserver: ResizeObserver | null = null
  private disposed = false

  // Pan state: the ground point grabbed at pointerdown, kept pinned to the
  // cursor while dragging (re-derived after every camera move).
  private panning = false
  private grabbed: THREE.Vector3 | null = null

  constructor(canvas: HTMLCanvasElement, options: Tfwr3DSceneOptions = {}) {
    this.canvas = canvas
    this.options = options
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    this.scene.background = new THREE.Color(BACKGROUND_COLOR)
    this.camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 2000)

    this.resize()
    this.resizeObserver = new ResizeObserver(() => this.resize())
    this.resizeObserver.observe(canvas)
  }

  /** Attach pointer (pan) and wheel (zoom) listeners. */
  bind() {
    this.canvas.addEventListener('pointerdown', this.onPointerDown)
    this.canvas.addEventListener('wheel', this.onWheel, { passive: false })
  }

  dispose() {
    this.disposed = true
    this.unbind()
    this.resizeObserver?.disconnect()
    for (const mesh of this.tileMeshes) {
      mesh.geometry?.dispose()
    }
    this.tileGeometry?.dispose()
    if (this.trailLine) {
      this.trailLine.geometry.dispose()
      ;(this.trailLine.material as THREE.Material).dispose()
      this.trailLine = null
    }
    this.droneRing?.geometry.dispose()
    ;(this.droneRing?.material as THREE.Material | undefined)?.dispose()
    this.droneRing = null
    this.droneSprite = null
    for (const material of this.tileMaterials.values()) material.dispose()
    for (const material of this.entityMaterials.values()) {
      material.map?.dispose()
      material.dispose()
    }
    for (const texture of this.textureCache.values()) texture.dispose()
    this.tileMaterials.clear()
    this.entityMaterials.clear()
    this.textureCache.clear()
    this.entitySprites.clear()
    this.renderer.dispose()
  }

  /** Rebuild (or update in place) the ground tiles and entity sprites. */
  setBoard(board: Array<Array<Tfwr3DBoardCell | null | undefined> | null | undefined>, boardSize: number) {
    if (boardSize !== this.boardSize) {
      this.boardSize = boardSize
      this.fitDist = this.computeFitDistance()
      this.zoom = 1
      this.target.set(0, 0, 0)
      this.rebuildTileMeshes()
      this.updateCamera()
      this.options.onCameraChange?.()
    }
    this.rebuildTiles(board)
    this.rebuildEntities(board)
    this.render()
  }

  /** Move (or hide, when out of range) the drone marker. */
  setDrone(x: number, y: number) {
    const size = this.boardSize
    if (!this.droneSprite || !this.droneRing) {
      this.droneSprite = this.makeSprite('/tfwr/drone.svg', DRONE_SPRITE_SCALE)
      const ringGeometry = new THREE.RingGeometry(0.32, 0.44, 32)
      ringGeometry.rotateX(-Math.PI / 2)
      this.droneRing = new THREE.Mesh(
        ringGeometry,
        new THREE.MeshBasicMaterial({ color: DRONE_RING_COLOR }),
      )
      this.scene.add(this.droneRing, this.droneSprite)
    }
    const visible = size > 0 && x >= 0 && y >= 0 && x < size && y < size
    this.droneSprite.visible = visible
    this.droneRing.visible = visible
    if (visible) {
      const world = this.cellToWorld(x, y)
      this.droneSprite.position.set(world.x, ENTITY_SCALE / 2 + 0.15, world.z)
      this.droneRing.position.set(world.x, 0.02, world.z)
    }
    this.render()
  }

  /** Replace the replay trail polyline (board coordinates, oldest first). */
  setTrail(points: Tfwr3DPoint[]) {
    if (this.trailLine) {
      this.scene.remove(this.trailLine)
      this.trailLine.geometry.dispose()
      ;(this.trailLine.material as THREE.Material).dispose()
      this.trailLine = null
    }
    if (points.length >= 2 && this.boardSize > 0) {
      const vertices = points.map((point) => {
        const world = this.cellToWorld(point.x, point.y)
        return new THREE.Vector3(world.x, TRAIL_Y, world.z)
      })
      const geometry = new THREE.BufferGeometry().setFromPoints(vertices)
      this.trailLine = new THREE.Line(
        geometry,
        new THREE.LineBasicMaterial({ color: TRAIL_COLOR, transparent: true, opacity: 0.6 }),
      )
      this.scene.add(this.trailLine)
    }
    this.render()
  }

  /** Zoom around the viewport center (or a client point when given). */
  zoomBy(factor: number, clientX?: number, clientY?: number) {
    const next = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, this.zoom * factor))
    if (next === this.zoom) return
    if (clientX !== undefined && clientY !== undefined && this.boardSize > 0) {
      // Keep the ground point under the cursor stationary while dollying.
      // groundPointFor is target-relative, so the world anchor needs the
      // current target added before the new target is derived from it.
      const ndc = this.toNdc(clientX, clientY)
      const anchor = this.groundPointFor(ndc.x, ndc.y, this.distance()).add(this.target)
      this.zoom = next
      this.target.copy(anchor).sub(this.groundPointFor(ndc.x, ndc.y, this.distance()))
      this.clampTarget()
    } else {
      this.zoom = next
    }
    this.updateCamera()
    this.options.onCameraChange?.()
    this.render()
  }

  /** Back to the default framing of the whole board. */
  reset() {
    this.zoom = 1
    this.target.set(0, 0, 0)
    this.updateCamera()
    this.options.onCameraChange?.()
    this.render()
  }

  getZoomPercent(): number {
    return Math.round(this.zoom * 100)
  }

  /** Board cell under a client point, or null when off the board. */
  cellAt(clientX: number, clientY: number): Tfwr3DPoint | null {
    if (this.boardSize === 0) return null
    const point = this.groundPoint(clientX, clientY)
    if (!point) return null
    const x = Math.floor(point.x + this.boardSize / 2)
    const y = this.boardSize - 1 - Math.floor(point.z + this.boardSize / 2)
    if (x < 0 || y < 0 || x >= this.boardSize || y >= this.boardSize) return null
    return { x, y }
  }

  /**
   * Screen position (px, relative to the canvas) of a board cell at the given
   * height, or null when the point is behind the camera.
   */
  project(x: number, y: number, height = 0.5): { left: number; top: number } | null {
    if (this.boardSize === 0) return null
    const world = this.cellToWorld(x, y)
    const vector = new THREE.Vector3(world.x, height, world.z).project(this.camera)
    if (vector.z > 1) return null
    return {
      left: (vector.x * 0.5 + 0.5) * this.width,
      top: (-vector.y * 0.5 + 0.5) * this.height,
    }
  }

  // --- internals -----------------------------------------------------------

  private distance(): number {
    return this.fitDist / this.zoom
  }

  /**
   * Camera distance at which the whole board fits the frustum. The binding
   * corners are the two nearest ones: with the camera along VIEW_DIR at
   * distance d, a corner (px, 0, pz) projects with depth (d - cos(pz)) and
   * offsets (px horizontal, sin(pz) vertical), so both the vertical and the
   * (aspect-dependent) horizontal half-FOV must contain it.
   */
  private computeFitDistance(): number {
    const half = this.boardSize / 2
    const tanV = Math.tan((FOV / 2) * (Math.PI / 180))
    const aspect = this.height > 0 ? this.width / this.height : 1
    const need = Math.max(Math.sin(ELEVATION) / tanV, 1 / (tanV * aspect))
    // 8% breathing room so tiles are not cut by the viewport edge.
    return 1.08 * half * (Math.cos(ELEVATION) + need)
  }

  private cellToWorld(x: number, y: number): THREE.Vector3 {
    // Board north (high y) points away from the camera, like the 2D map.
    const half = this.boardSize / 2
    return new THREE.Vector3(x + 0.5 - half, 0, this.boardSize / 2 - y - 0.5)
  }

  private updateCamera() {
    this.camera.position.copy(this.target).addScaledVector(VIEW_DIR, this.distance())
    this.camera.lookAt(this.target)
    this.camera.updateMatrixWorld()
  }

  private clampTarget() {
    const limit = this.boardSize
    this.target.x = Math.min(limit, Math.max(-limit, this.target.x))
    this.target.z = Math.min(limit, Math.max(-limit, this.target.z))
  }

  private toNdc(clientX: number, clientY: number): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect()
    return {
      x: ((clientX - rect.left) / rect.width) * 2 - 1,
      y: -((clientY - rect.top) / rect.height) * 2 + 1,
    }
  }

  /**
   * Ground point (y = 0) for an NDC position at a given camera distance. The
   * camera orientation is fixed, so the ray direction only depends on the NDC
   * position; this returns the point relative to a target at the origin.
   */
  private groundPointFor(ndcX: number, ndcY: number, dist: number): THREE.Vector3 {
    this.raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), this.camera)
    const direction = this.raycaster.ray.direction
    const origin = VIEW_DIR.clone().multiplyScalar(dist)
    const t = -origin.y / direction.y
    return origin.addScaledVector(direction, t)
  }

  private groundPoint(clientX: number, clientY: number): THREE.Vector3 | null {
    const ndc = this.toNdc(clientX, clientY)
    const point = this.groundPointFor(ndc.x, ndc.y, this.distance())
    return this.target.clone().add(point)
  }

  private texture(url: string): THREE.Texture {
    let texture = this.textureCache.get(url)
    if (!texture) {
      texture = this.textureLoader.load(url, () => this.render())
      texture.colorSpace = THREE.SRGBColorSpace
      this.textureCache.set(url, texture)
    }
    return texture
  }

  private tileMaterial(url: string | null): THREE.Material {
    const key = url ?? '__empty__'
    let material = this.tileMaterials.get(key)
    if (!material) {
      material = url
        ? new THREE.MeshBasicMaterial({ map: this.texture(url) })
        : new THREE.MeshBasicMaterial({ color: TILE_GAP_COLOR })
      this.tileMaterials.set(key, material)
    }
    return material
  }

  private entityMaterial(url: string): THREE.SpriteMaterial {
    let material = this.entityMaterials.get(url)
    if (!material) {
      material = new THREE.SpriteMaterial({ map: this.texture(url), transparent: true })
      this.entityMaterials.set(url, material)
    }
    return material
  }

  private makeSprite(url: string, scale: number): THREE.Sprite {
    const sprite = new THREE.Sprite(this.entityMaterial(url))
    sprite.scale.set(scale, scale, 1)
    return sprite
  }

  private rebuildTileMeshes() {
    for (const mesh of this.tileMeshes) {
      this.scene.remove(mesh)
      mesh.dispose()
    }
    this.tileMeshes = []
    if (this.boardSize === 0) return
    this.tileGeometry = new THREE.BoxGeometry(TILE_SIZE, TILE_HEIGHT, TILE_SIZE)
    // One instanced mesh per ground kind; capacity covers the whole board.
    const capacity = this.boardSize * this.boardSize
    for (const key of ['__grass__', '__soil__', '__empty__']) {
      const url = key === '__grass__' ? groundTexture('Grassland')
        : key === '__soil__' ? groundTexture('Soil')
        : null
      const mesh = new THREE.InstancedMesh(this.tileGeometry, this.tileMaterial(url), capacity)
      mesh.count = 0
      // Instance matrices move tiles across the board; the default bounding
      // sphere (unit box) would cull them incorrectly.
      mesh.frustumCulled = false
      this.scene.add(mesh)
      this.tileMeshes.push(mesh)
    }
  }

  private rebuildTiles(board: Array<Array<Tfwr3DBoardCell | null | undefined> | null | undefined>) {
    if (this.boardSize === 0 || this.tileMeshes.length < 3) return
    const [grass, soil, empty] = this.tileMeshes
    const counts = [0, 0, 0]
    const matrix = new THREE.Matrix4()
    const rows = board?.length ?? 0
    for (let y = 0; y < this.boardSize; y++) {
      const row = board?.[rows - 1 - y]
      for (let x = 0; x < this.boardSize; x++) {
        const cell = (row as Array<Tfwr3DBoardCell | null | undefined> | undefined)?.[x]
        const ground = groundTexture(cell?.ground)
        const bucket = ground === groundTexture('Grassland') ? 0
          : ground === groundTexture('Soil') ? 1
          : 2
        const mesh = [grass, soil, empty][bucket]!
        const index = counts[bucket]!
        if (index >= mesh.instanceMatrix.count) continue
        const world = this.cellToWorld(x, y)
        matrix.makeTranslation(world.x, -TILE_HEIGHT / 2, world.z)
        mesh.setMatrixAt(index, matrix)
        counts[bucket] = index + 1
      }
    }
    const meshes = [grass, soil, empty]
    for (let i = 0; i < meshes.length; i++) {
      meshes[i]!.count = counts[i]!
      meshes[i]!.instanceMatrix.needsUpdate = true
    }
  }

  private rebuildEntities(board: Array<Array<Tfwr3DBoardCell | null | undefined> | null | undefined>) {
    if (this.boardSize === 0) return
    const wanted = new Map<string, { url: string; world: THREE.Vector3 }>()
    const rows = board?.length ?? 0
    for (let y = 0; y < this.boardSize; y++) {
      const row = board?.[rows - 1 - y]
      for (let x = 0; x < this.boardSize; x++) {
        const cell = (row as Array<Tfwr3DBoardCell | null | undefined> | undefined)?.[x]
        const url = entityTexture(cell?.entity ?? null)
        if (!url) continue
        wanted.set(`${x},${y}`, { url, world: this.cellToWorld(x, y) })
      }
    }
    // Remove sprites whose cell no longer has an entity.
    for (const [key, sprite] of this.entitySprites) {
      if (!wanted.has(key)) {
        this.scene.remove(sprite)
        this.entitySprites.delete(key)
      }
    }
    // Add or reposition the rest; materials are shared per texture URL.
    for (const [key, { url, world }] of wanted) {
      let sprite = this.entitySprites.get(key)
      if (!sprite) {
        sprite = this.makeSprite(url, ENTITY_SCALE)
        this.entitySprites.set(key, sprite)
        this.scene.add(sprite)
      }
      sprite.position.set(world.x, ENTITY_SCALE / 2, world.z)
    }
    this.render()
  }

  private onPointerDown = (event: PointerEvent) => {
    if (event.button !== 0 && event.button !== 1) return
    this.panning = true
    this.grabbed = this.groundPoint(event.clientX, event.clientY)
    window.addEventListener('pointermove', this.onPointerMove)
    window.addEventListener('pointerup', this.onPointerUp)
  }

  private onPointerMove = (event: PointerEvent) => {
    if (!this.panning || !this.grabbed) return
    const current = this.groundPoint(event.clientX, event.clientY)
    if (!current) return
    // Move the camera so the grabbed ground point follows the cursor.
    this.target.add(this.grabbed.clone().sub(current))
    this.clampTarget()
    this.updateCamera()
    this.grabbed = this.groundPoint(event.clientX, event.clientY)
    this.options.onCameraChange?.()
    this.render()
  }

  private onPointerUp = () => {
    this.panning = false
    this.grabbed = null
    window.removeEventListener('pointermove', this.onPointerMove)
    window.removeEventListener('pointerup', this.onPointerUp)
  }

  private onWheel = (event: WheelEvent) => {
    event.preventDefault()
    this.zoomBy(event.deltaY < 0 ? 1.1 : 1 / 1.1, event.clientX, event.clientY)
  }

  private unbind() {
    this.canvas.removeEventListener('wheel', this.onWheel)
    this.canvas.removeEventListener('pointerdown', this.onPointerDown)
    window.removeEventListener('pointermove', this.onPointerMove)
    window.removeEventListener('pointerup', this.onPointerUp)
  }

  private resize() {
    const width = this.canvas.clientWidth
    const height = this.canvas.clientHeight
    if (width === 0 || height === 0) return
    this.width = width
    this.height = height
    this.renderer.setSize(width, height, false)
    this.camera.aspect = width / height
    this.camera.updateProjectionMatrix()
    // Reframe so 100% zoom still fits the whole board for the new aspect.
    this.fitDist = this.computeFitDistance()
    this.updateCamera()
    this.options.onCameraChange?.()
    this.render()
  }

  private render() {
    if (this.disposed) return
    this.renderer.render(this.scene, this.camera)
  }
}