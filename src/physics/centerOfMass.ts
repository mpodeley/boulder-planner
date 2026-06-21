import type { Vec2 } from '../core/vec'
import type { Particle } from './verlet'
import type { Limb } from '../core/types'

// Centro de masa: promedio de posiciones ponderado por masa.
export function centerOfMass(particles: Particle[]): Vec2 {
  let mx = 0
  let my = 0
  let m = 0
  for (const p of particles) {
    mx += p.pos.x * p.mass
    my += p.pos.y * p.mass
    m += p.mass
  }
  return m > 0 ? { x: mx / m, y: my / m } : { x: 0, y: 0 }
}

export interface ContactPoint {
  pos: Vec2
  limb: Limb
}

export interface BalanceResult {
  score: number // 0..100
  barnDoor: boolean
  supportMin: number // x mundo
  supportMax: number
  withinBase: boolean
}

// Modelo de equilibrio HEURÍSTICO (v1, refinable). La idea:
//  - El "base de apoyo" horizontal es el intervalo [minX,maxX] de los contactos.
//  - Si la vertical del COM cae dentro del intervalo, la postura está balanceada.
//  - El error horizontal fuera del intervalo (en metros) penaliza el score.
//  - Menos contactos = menos margen. Aviso de barn-door cuando los dos únicos
//    contactos están del mismo lado del cuerpo (la "puerta" se abre hacia afuera).
const TOLERANCE_M = 0.25

export function evaluateBalance(
  com: Vec2,
  contacts: ContactPoint[],
  pixelsPerMeter: number,
): BalanceResult {
  if (contacts.length === 0) {
    return { score: 0, barnDoor: false, supportMin: com.x, supportMax: com.x, withinBase: false }
  }

  const xs = contacts.map((c) => c.pos.x)
  const supportMin = Math.min(...xs)
  const supportMax = Math.max(...xs)
  const withinBase = com.x >= supportMin && com.x <= supportMax

  // Error horizontal fuera del intervalo de apoyo, en metros.
  let errorPx = 0
  if (com.x < supportMin) errorPx = supportMin - com.x
  else if (com.x > supportMax) errorPx = com.x - supportMax
  const errorM = errorPx / pixelsPerMeter

  let score = 100 * clamp01(1 - errorM / TOLERANCE_M)

  // Penalización por pocos contactos (un punto de apoyo casi nunca es estable).
  if (contacts.length === 1) score *= 0.35
  else if (contacts.length === 2) score *= 0.7

  const barnDoor = detectBarnDoor(contacts, com)
  if (barnDoor) score *= 0.5

  return {
    score: Math.round(clamp01(score / 100) * 100),
    barnDoor,
    supportMin,
    supportMax,
    withinBase,
  }
}

// Barn-door: exactamente dos contactos, ambos del mismo lado del eje vertical del
// COM. Sin nada del lado opuesto, el cuerpo rota hacia afuera como una puerta.
function detectBarnDoor(contacts: ContactPoint[], com: Vec2): boolean {
  if (contacts.length !== 2) return false
  const side = (x: number) => Math.sign(x - com.x)
  const s0 = side(contacts[0].pos.x)
  const s1 = side(contacts[1].pos.x)
  return s0 !== 0 && s0 === s1
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v))
}
