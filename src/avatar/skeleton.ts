import type { Vec2 } from '../core/vec'
import { clone, dist } from '../core/vec'
import { JOINTS, type JointName, type Pose, type SkeletonConfig } from '../core/types'
import { makeParticle, pin, unpin, type Particle } from '../physics/verlet'
import type { AngleConstraint, DistanceConstraint } from '../physics/constraints'
import type { Body } from '../physics/solver'
import { MASS_FRACTION, segmentLengths } from './anthropometry'

const HALF = Math.PI - 0.02 // tope para articulaciones (casi recto)

// Pares de huesos (restricción de distancia). El rest length se calcula desde la
// pose neutra, así queda consistente con la antropometría.
const BONES: [JointName, JointName][] = [
  ['pelvis', 'chest'],
  ['chest', 'neck'],
  ['neck', 'head'],
  ['chest', 'shoulderL'],
  ['chest', 'shoulderR'],
  ['shoulderL', 'shoulderR'],
  ['pelvis', 'hipL'],
  ['pelvis', 'hipR'],
  ['hipL', 'hipR'],
  ['shoulderL', 'hipL'], // brace de torso
  ['shoulderR', 'hipR'],
  ['shoulderL', 'elbowL'],
  ['elbowL', 'wristL'],
  ['shoulderR', 'elbowR'],
  ['elbowR', 'wristR'],
  ['hipL', 'kneeL'],
  ['kneeL', 'ankleL'],
  ['hipR', 'kneeR'],
  ['kneeR', 'ankleR'],
]

// Huesos que se dibujan (sin los braces internos del torso).
export const DRAW_BONES: [JointName, JointName][] = [
  ['pelvis', 'chest'],
  ['chest', 'neck'],
  ['neck', 'head'],
  ['shoulderL', 'shoulderR'],
  ['hipL', 'hipR'],
  ['shoulderL', 'elbowL'],
  ['elbowL', 'wristL'],
  ['shoulderR', 'elbowR'],
  ['elbowR', 'wristR'],
  ['hipL', 'kneeL'],
  ['kneeL', 'ankleL'],
  ['hipR', 'kneeR'],
  ['kneeR', 'ankleR'],
]

// Límites articulares: [a, mid, b, min, max].
const ANGLES: [JointName, JointName, JointName, number, number][] = [
  ['shoulderL', 'elbowL', 'wristL', 0.35, HALF],
  ['shoulderR', 'elbowR', 'wristR', 0.35, HALF],
  ['hipL', 'kneeL', 'ankleL', 0.35, HALF],
  ['hipR', 'kneeR', 'ankleR', 0.35, HALF],
]

export class Avatar {
  particles: Record<JointName, Particle>
  body: Body

  config: SkeletonConfig
  pixelsPerMeter: number

  constructor(config: SkeletonConfig, pixelsPerMeter: number) {
    this.config = config
    this.pixelsPerMeter = pixelsPerMeter
    const positions = neutralPositions(config, pixelsPerMeter, { x: 0, y: 0 })
    this.particles = {} as Record<JointName, Particle>

    const totalFraction = JOINTS.reduce((s, j) => s + MASS_FRACTION[j], 0)
    for (const j of JOINTS) {
      const mass = (MASS_FRACTION[j] / totalFraction) * config.massKg
      this.particles[j] = makeParticle(positions[j], Math.max(mass, 1e-3))
    }

    const distance: DistanceConstraint[] = BONES.map(([a, b]) => ({
      a: this.particles[a],
      b: this.particles[b],
      rest: dist(positions[a], positions[b]),
      stiffness: 1,
    }))
    const angle: AngleConstraint[] = ANGLES.map(([a, mid, b, min, max]) => ({
      a: this.particles[a],
      mid: this.particles[mid],
      b: this.particles[b],
      min,
      max,
      stiffness: 0.3,
    }))

    this.body = { particles: JOINTS.map((j) => this.particles[j]), distance, angle }
  }

  getPose(): Pose {
    const pose = {} as Pose
    for (const j of JOINTS) pose[j] = clone(this.particles[j].pos)
    return pose
  }

  setPose(pose: Pose): void {
    for (const j of JOINTS) {
      const p = this.particles[j]
      p.pos = clone(pose[j])
      p.prev = clone(pose[j]) // resetea la velocidad
      if (p.pinned) p.pinPos = clone(pose[j])
    }
  }

  // Coloca la pose neutra con la pelvis en `root` (mundo).
  resetTo(root: Vec2): void {
    const positions = neutralPositions(this.config, this.pixelsPerMeter, root)
    for (const j of JOINTS) {
      unpin(this.particles[j])
      this.particles[j].pos = clone(positions[j])
      this.particles[j].prev = clone(positions[j])
    }
  }

  pinJoint(j: JointName, at: Vec2): void {
    pin(this.particles[j], at)
  }

  unpinJoint(j: JointName): void {
    unpin(this.particles[j])
  }
}

// Pose neutra de pie (y hacia arriba), pelvis en `root`. Unidades: px de mundo.
export function neutralPositions(
  config: SkeletonConfig,
  ppm: number,
  root: Vec2,
): Record<JointName, Vec2> {
  const s = segmentLengths(config.heightM)
  const m = (v: number) => v * ppm // metros -> px
  const at = (x: number, y: number): Vec2 => ({ x: root.x + m(x), y: root.y + m(y) })

  return {
    pelvis: at(0, 0),
    hipL: at(-s.hipHalf, 0),
    hipR: at(s.hipHalf, 0),
    chest: at(0, s.trunk),
    neck: at(0, s.trunk + s.neck),
    head: at(0, s.trunk + s.neck + s.head),
    shoulderL: at(-s.shoulderHalf, s.trunk),
    shoulderR: at(s.shoulderHalf, s.trunk),
    // brazos colgando ligeramente abiertos
    elbowL: at(-s.shoulderHalf - 0.03, s.trunk - s.upperArm),
    elbowR: at(s.shoulderHalf + 0.03, s.trunk - s.upperArm),
    wristL: at(-s.shoulderHalf - 0.05, s.trunk - s.upperArm - s.foreArm),
    wristR: at(s.shoulderHalf + 0.05, s.trunk - s.upperArm - s.foreArm),
    // piernas hacia abajo
    kneeL: at(-s.hipHalf, -s.thigh),
    kneeR: at(s.hipHalf, -s.thigh),
    ankleL: at(-s.hipHalf, -s.thigh - s.shank),
    ankleR: at(s.hipHalf, -s.thigh - s.shank),
  }
}
