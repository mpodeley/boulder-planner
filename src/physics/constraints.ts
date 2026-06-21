import type { Particle } from './verlet'
import { angleAt, dist, sub, len, scale, add } from '../core/vec'

// Restricción de distancia (hueso): mantiene |a-b| ≈ restLength repartiendo la
// corrección según masa inversa (las partículas ancladas no se mueven).
export interface DistanceConstraint {
  a: Particle
  b: Particle
  rest: number
  stiffness: number // 0..1
}

// Restricción de ángulo (límite articular) en el vértice `mid`. El ángulo
// formado por a-mid-b se fuerza dentro de [min,max] (radianes). Blanda: empuja
// los extremos hacia el borde violado.
export interface AngleConstraint {
  a: Particle
  mid: Particle
  b: Particle
  min: number
  max: number
  stiffness: number
}

function invMass(p: Particle): number {
  return p.pinned ? 0 : 1 / Math.max(p.mass, 1e-3)
}

export function solveDistance(c: DistanceConstraint): void {
  const { a, b } = c
  const d = sub(b.pos, a.pos)
  const l = len(d) || 1e-6
  const diff = (l - c.rest) / l
  const wa = invMass(a)
  const wb = invMass(b)
  const wsum = wa + wb
  if (wsum === 0) return
  const k = c.stiffness * diff
  a.pos = add(a.pos, scale(d, (wa / wsum) * k))
  b.pos = sub(b.pos, scale(d, (wb / wsum) * k))
}

export function solveAngle(c: AngleConstraint): void {
  const { a, mid, b } = c
  const theta = angleAt(mid.pos, a.pos, b.pos)
  let target = theta
  if (theta < c.min) target = c.min
  else if (theta > c.max) target = c.max
  else return // dentro de rango: nada que hacer

  // Rotamos cada extremo alrededor de `mid` la mitad de la corrección,
  // ponderando por masa inversa para no mover lo anclado.
  const delta = (target - theta) * c.stiffness
  const wa = invMass(a)
  const wb = invMass(b)
  const wsum = wa + wb
  if (wsum === 0) return
  rotateAround(a, mid, -delta * (wa / wsum))
  rotateAround(b, mid, delta * (wb / wsum))
}

function rotateAround(p: Particle, pivot: Particle, angle: number): void {
  if (p.pinned) return
  const c = Math.cos(angle)
  const s = Math.sin(angle)
  const dx = p.pos.x - pivot.pos.x
  const dy = p.pos.y - pivot.pos.y
  p.pos = {
    x: pivot.pos.x + dx * c - dy * s,
    y: pivot.pos.y + dx * s + dy * c,
  }
}

// Re-impone los anclajes tras una pasada de restricciones.
export function reapplyPin(p: Particle): void {
  if (p.pinned && p.pinPos) {
    p.pos = { x: p.pinPos.x, y: p.pinPos.y }
  }
}

export { dist }
