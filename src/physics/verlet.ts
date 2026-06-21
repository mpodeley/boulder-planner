import type { Vec2 } from '../core/vec'
import { clone } from '../core/vec'

// Partícula de integración Verlet. No guarda velocidad explícita: se deduce de
// (pos - prev). Si está anclada (pin), se mantiene en `pinPos` y la gravedad y
// las restricciones no la mueven — así modelamos manos/pies fijados a un hold o
// articulaciones lockeadas por el usuario.
export interface Particle {
  pos: Vec2
  prev: Vec2
  mass: number
  pinned: boolean
  pinPos: Vec2 | null
}

export function makeParticle(pos: Vec2, mass: number): Particle {
  return { pos: clone(pos), prev: clone(pos), mass, pinned: false, pinPos: null }
}

export function pin(p: Particle, at: Vec2): void {
  p.pinned = true
  p.pinPos = clone(at)
  p.pos = clone(at)
  p.prev = clone(at)
}

export function unpin(p: Particle): void {
  p.pinned = false
  p.pinPos = null
}

// Integración Verlet de un paso. `gravity` ya viene en unidades de mundo (px/s²),
// `dt` en segundos. `damping` < 1 disipa energía para que el ragdoll se asiente.
export function integrate(p: Particle, gravity: Vec2, dt: number, damping: number): void {
  if (p.pinned && p.pinPos) {
    p.pos = clone(p.pinPos)
    p.prev = clone(p.pinPos)
    return
  }
  const vx = (p.pos.x - p.prev.x) * damping
  const vy = (p.pos.y - p.prev.y) * damping
  p.prev = clone(p.pos)
  p.pos = {
    x: p.pos.x + vx + gravity.x * dt * dt,
    y: p.pos.y + vy + gravity.y * dt * dt,
  }
}
