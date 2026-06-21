import { describe, expect, it } from 'vitest'
import { Avatar } from './skeleton'
import { settle } from '../physics/solver'
import { centerOfMass } from '../physics/centerOfMass'
import { dist } from '../core/vec'

const PPM = 200

function settleOpts() {
  return { gravity: { x: 0, y: -9.81 * PPM }, dt: 1 / 60, damping: 0.9, iterations: 16 }
}

describe('Avatar + solver (integración)', () => {
  it('colgando de ambas manos, el cuerpo queda por debajo de las muñecas', () => {
    const avatar = new Avatar({ heightM: 1.75, massKg: 70 }, PPM)
    avatar.resetTo({ x: 0, y: 0 })

    // fijar ambas muñecas arriba (como agarrado de dos presas altas)
    avatar.pinJoint('wristL', { x: -30, y: 300 })
    avatar.pinJoint('wristR', { x: 30, y: 300 })

    settle(avatar.body, settleOpts(), 600)

    const pose = avatar.getPose()
    // la pelvis y los pies cuelgan por debajo de las manos
    expect(pose.pelvis.y).toBeLessThan(pose.wristL.y)
    expect(pose.ankleL.y).toBeLessThan(pose.pelvis.y)
    // el COM queda aproximadamente centrado entre las manos
    const com = centerOfMass(avatar.body.particles)
    expect(com.x).toBeGreaterThan(-60)
    expect(com.x).toBeLessThan(60)
  })

  it('mantiene las longitudes de hueso tras asentarse (restricciones rígidas)', () => {
    const avatar = new Avatar({ heightM: 1.8, massKg: 75 }, PPM)
    avatar.resetTo({ x: 0, y: 0 })
    const restUpperArm = dist(
      avatar.particles.shoulderL.pos,
      avatar.particles.elbowL.pos,
    )
    avatar.pinJoint('wristR', { x: 0, y: 200 })
    settle(avatar.body, settleOpts(), 400)
    const after = dist(avatar.particles.shoulderL.pos, avatar.particles.elbowL.pos)
    // el hueso no debería estirarse más de ~5%
    expect(Math.abs(after - restUpperArm) / restUpperArm).toBeLessThan(0.05)
  })
})
