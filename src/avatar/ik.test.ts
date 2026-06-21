import { describe, expect, it } from 'vitest'
import { twoBoneIK } from './ik'
import { dist } from '../core/vec'

describe('twoBoneIK', () => {
  it('alcanza el objetivo y respeta las longitudes de hueso', () => {
    const root = { x: 0, y: 0 }
    const target = { x: 3, y: 0 }
    const l1 = 2
    const l2 = 2
    const { mid, end, reachable } = twoBoneIK(root, target, l1, l2, 1)
    expect(reachable).toBe(true)
    expect(dist(root, mid)).toBeCloseTo(l1, 3)
    expect(dist(mid, end)).toBeCloseTo(l2, 3)
    expect(dist(end, target)).toBeCloseTo(0, 3)
  })

  it('marca no alcanzable cuando el objetivo está muy lejos', () => {
    const { reachable, end } = twoBoneIK({ x: 0, y: 0 }, { x: 100, y: 0 }, 2, 2, 1)
    expect(reachable).toBe(false)
    // el efector queda en el alcance máximo sobre la línea
    expect(end.x).toBeCloseTo(4, 1)
  })

  it('bendDir invierte el lado del codo/rodilla', () => {
    const a = twoBoneIK({ x: 0, y: 0 }, { x: 3, y: 0 }, 2, 2, 1)
    const b = twoBoneIK({ x: 0, y: 0 }, { x: 3, y: 0 }, 2, 2, -1)
    expect(Math.sign(a.mid.y)).toBe(-Math.sign(b.mid.y))
  })
})
