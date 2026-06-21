import { JOINTS, type Move, type Pose } from '../core/types'
import { lerp } from '../core/vec'

const smooth = (t: number): number => t * t * (3 - 2 * t) // smoothstep

export function lerpPose(a: Pose, b: Pose, t: number): Pose {
  const e = smooth(Math.max(0, Math.min(1, t)))
  const out = {} as Pose
  for (const j of JOINTS) out[j] = lerp(a[j], b[j], e)
  return out
}

// Pose interpolada en el tiempo continuo `t` (en "tomas": 0 = primera toma,
// moves.length-1 = última). Devuelve null si no hay tomas.
export function poseAt(moves: Move[], t: number): Pose | null {
  if (moves.length === 0) return null
  if (moves.length === 1) return moves[0].pose
  const clamped = Math.max(0, Math.min(moves.length - 1, t))
  const i = Math.floor(clamped)
  const frac = clamped - i
  if (i >= moves.length - 1) return moves[moves.length - 1].pose
  return lerpPose(moves[i].pose, moves[i + 1].pose, frac)
}
