import type { Vec2 } from '../core/vec'
import { dist, normalize, sub } from '../core/vec'

// IK analítica de dos huesos (ley de cosenos). Dado el origen (hombro/cadera) y
// el objetivo del efector (muñeca/tobillo), devuelve la posición de la
// articulación media (codo/rodilla). `bendDir` (+1/-1) elige hacia qué lado
// dobla la rodilla/codo. Se usa como pose inicial razonable antes de que el
// solver Verlet asiente la postura (modo híbrido).
export function twoBoneIK(
  root: Vec2,
  target: Vec2,
  l1: number,
  l2: number,
  bendDir: number,
): { mid: Vec2; end: Vec2; reachable: boolean } {
  const dRaw = dist(root, target)
  const minReach = Math.abs(l1 - l2) + 1e-3
  const maxReach = l1 + l2 - 1e-3
  const reachable = dRaw <= maxReach && dRaw >= minReach
  const d = Math.max(minReach, Math.min(maxReach, dRaw))

  const dir = normalize(sub(target, root))
  const baseAngle = Math.atan2(dir.y, dir.x)
  // Ángulo en el origen entre el hueso 1 y la línea root->target.
  const cosA = (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d)
  const a = Math.acos(Math.max(-1, Math.min(1, cosA)))
  const midAngle = baseAngle + bendDir * a

  const mid: Vec2 = {
    x: root.x + l1 * Math.cos(midAngle),
    y: root.y + l1 * Math.sin(midAngle),
  }
  // Si el objetivo no es alcanzable, el efector queda en el alcance máximo sobre
  // la línea root->target.
  const end: Vec2 = reachable
    ? { x: target.x, y: target.y }
    : { x: root.x + dir.x * d, y: root.y + dir.y * d }

  return { mid, end, reachable }
}
