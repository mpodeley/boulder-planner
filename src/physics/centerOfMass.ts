import { perpDistanceToLine, len, sub, type Vec2 } from '../core/vec'
import type { Particle } from './verlet'
import type { Limb, HoldType } from '../core/types'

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
  type: HoldType
}

export interface BalanceResult {
  score: number // 0..100
  barnDoor: boolean
  supportMin: number // x mundo
  supportMax: number
  withinBase: boolean
  // diagnósticos (para UI / tests)
  frictionFactor: number // 0..1, calidad media de las presas cargadas
  leverArmM: number // brazo de palanca del barn-door en metros
  assisted: boolean // hay manos por encima del COM traccionando
}

// --- Modelo de equilibrio v2 (explicable) ------------------------------------
// score = 100 · baseFactor · contactFactor · frictionFactor · barnDoorFactor
//
// A diferencia de la v1, distingue el rol de cada extremidad:
//  - Los PIES dan compresión: el COM debe caer sobre su base (como estar parado).
//  - Las MANOS dan tensión: una mano por encima del COM puede traccionarlo hacia
//    su lado, así que ensancha la base efectiva de apoyo (contrabalance).
// Además pondera por el tipo de presa (fricción) y modela el barn-door como un
// torque continuo sobre el eje que une dos contactos, no como un booleano crudo.

// Calidad/fricción por tipo de presa (0..1). Un jug es bombero; una romería resbala.
const HOLD_QUALITY: Record<HoldType, number> = {
  jug: 1.0,
  pocket: 0.85,
  crimp: 0.8,
  pinch: 0.7,
  foot: 0.9,
  sloper: 0.5,
}

const TOLERANCE_M = 0.25 // margen horizontal de apoyo (compresión pura)
const ASSIST_BONUS = 1.6 // las manos asistiendo amplían el margen tolerable
const BARN_TOLERANCE_M = 0.3 // brazo de palanca que anula el score por barn-door
const BARN_WARN_M = 0.12 // brazo a partir del cual se avisa barn-door en la UI

const isHand = (limb: Limb): boolean => limb === 'LH' || limb === 'RH'

export function evaluateBalance(
  com: Vec2,
  contacts: ContactPoint[],
  pixelsPerMeter: number,
): BalanceResult {
  if (contacts.length === 0) {
    return {
      score: 0,
      barnDoor: false,
      supportMin: com.x,
      supportMax: com.x,
      withinBase: false,
      frictionFactor: 0,
      leverArmM: 0,
      assisted: false,
    }
  }

  const feet = contacts.filter((c) => !isHand(c.limb))
  const hands = contacts.filter((c) => isHand(c.limb))
  // Manos por encima del COM: pueden traccionar (cuelgue / contrabalance).
  const assistingHands = hands.filter((c) => c.pos.y > com.y)
  const assisted = assistingHands.length > 0

  // --- Base de apoyo efectiva (intervalo X) --------------------------------
  // Pies (compresión) + manos que traccionan desde arriba. Si no hay ninguno
  // (p. ej. solo manos por debajo del COM), cae a todos los contactos.
  let baseContacts = [...feet, ...assistingHands]
  if (baseContacts.length === 0) baseContacts = contacts
  const xs = baseContacts.map((c) => c.pos.x)
  const supportMin = Math.min(...xs)
  const supportMax = Math.max(...xs)
  const withinBase = com.x >= supportMin && com.x <= supportMax

  // Error horizontal fuera del intervalo, en metros.
  let errorPx = 0
  if (com.x < supportMin) errorPx = supportMin - com.x
  else if (com.x > supportMax) errorPx = com.x - supportMax
  const errorM = errorPx / pixelsPerMeter

  // Caso cuelgue puro (solo manos asistiendo, sin pies): péndulo auto-estable,
  // el COM cuelga debajo de las manos → mucho margen.
  const pureHang = feet.length === 0 && assisted
  const tolerance = TOLERANCE_M * (assisted ? ASSIST_BONUS : 1) * (pureHang ? 1.5 : 1)
  const baseFactor = clamp01(1 - errorM / tolerance)

  // --- Cantidad/rol de apoyos ----------------------------------------------
  const contactFactor = CONTACT_FACTOR[Math.min(contacts.length, 4)]

  // --- Fricción: media + eslabón débil -------------------------------------
  const qs = contacts.map((c) => HOLD_QUALITY[c.type])
  const meanQ = qs.reduce((s, q) => s + q, 0) / qs.length
  const minQ = Math.min(...qs)
  const frictionFactor = 0.5 * meanQ + 0.5 * minQ

  // --- Barn-door: rotación sobre el eje (casi vertical) de 2 contactos ------
  // Con exactamente dos apoyos el cuerpo puede rotar sobre la recta que los une,
  // como una puerta. El riesgo solo aparece si el eje es CASI VERTICAL (dos
  // apoyos apilados de un lado) y el COM queda hacia afuera: la palanca es la
  // distancia perpendicular del COM a la recta, ponderada por cuán vertical es
  // el eje. Dos pies en línea horizontal (eje horizontal) son una parada normal,
  // no un barn-door. Con 3+ apoyos hay un tercer punto que lo frena → sin riesgo.
  let leverArmM = 0
  let barnDoorFactor = 1
  if (contacts.length === 2) {
    const axis = sub(contacts[1].pos, contacts[0].pos)
    const verticalness = len(axis) > 1e-6 ? Math.abs(axis.y) / len(axis) : 0
    const perpPx = perpDistanceToLine(com, contacts[0].pos, contacts[1].pos)
    leverArmM = (perpPx / pixelsPerMeter) * verticalness
    barnDoorFactor = clamp01(1 - leverArmM / BARN_TOLERANCE_M)
  }
  const barnDoor = contacts.length === 2 && leverArmM > BARN_WARN_M

  const score01 = baseFactor * contactFactor * frictionFactor * barnDoorFactor

  return {
    score: Math.round(clamp01(score01) * 100),
    barnDoor,
    supportMin,
    supportMax,
    withinBase,
    frictionFactor,
    leverArmM,
    assisted,
  }
}

// Margen por cantidad de contactos: un punto casi nunca alcanza; cuatro es sólido.
const CONTACT_FACTOR = [0, 0.35, 0.7, 0.9, 1.0]

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v))
}
