import type { Vec2 } from '../core/vec'
import type { Particle } from './verlet'
import { integrate } from './verlet'
import {
  reapplyPin,
  solveAngle,
  solveDistance,
  type AngleConstraint,
  type DistanceConstraint,
} from './constraints'

// Conjunto de partículas + restricciones que el solver relaja. El avatar es un
// Body; cualquier estructura física futura (cuerda, segundo escalador) también.
export interface Body {
  particles: Particle[]
  distance: DistanceConstraint[]
  angle: AngleConstraint[]
}

export interface StepOptions {
  gravity: Vec2
  dt: number
  damping: number
  iterations: number
}

// Un paso de simulación: integrar y luego relajar restricciones N veces
// (Position-Based Dynamics). Más iteraciones = huesos más rígidos.
export function step(body: Body, opts: StepOptions): void {
  for (const p of body.particles) integrate(p, opts.gravity, opts.dt, opts.damping)
  for (let i = 0; i < opts.iterations; i++) {
    for (const c of body.distance) solveDistance(c)
    for (const c of body.angle) solveAngle(c)
    for (const p of body.particles) reapplyPin(p)
  }
}

// Corre varios pasos hasta que el movimiento total cae por debajo de `eps` o se
// alcanza `maxSteps`. Útil para "asentar" una pose tras posar una extremidad
// (el paso de física del modo híbrido) sin animar frame a frame.
export function settle(body: Body, opts: StepOptions, maxSteps = 240, eps = 1e-3): number {
  let s = 0
  for (; s < maxSteps; s++) {
    step(body, opts)
    let moved = 0
    for (const p of body.particles) {
      if (p.pinned) continue
      moved += Math.abs(p.pos.x - p.prev.x) + Math.abs(p.pos.y - p.prev.y)
    }
    if (moved < eps) break
  }
  return s
}

export type { Particle }
export type { DistanceConstraint, AngleConstraint }
