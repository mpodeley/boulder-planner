import { describe, expect, it } from 'vitest'
import { makeParticle, pin } from './verlet'
import { solveDistance } from './constraints'
import { centerOfMass, evaluateBalance } from './centerOfMass'
import { dist } from '../core/vec'

describe('centerOfMass', () => {
  it('pondera por masa', () => {
    const a = makeParticle({ x: 0, y: 0 }, 1)
    const b = makeParticle({ x: 10, y: 0 }, 3)
    const com = centerOfMass([a, b])
    expect(com.x).toBeCloseTo(7.5) // (0*1 + 10*3)/4
    expect(com.y).toBeCloseTo(0)
  })
})

describe('solveDistance', () => {
  it('lleva dos partículas libres a la longitud de reposo', () => {
    const a = makeParticle({ x: 0, y: 0 }, 1)
    const b = makeParticle({ x: 10, y: 0 }, 1)
    const c = { a, b, rest: 4, stiffness: 1 }
    for (let i = 0; i < 20; i++) solveDistance(c)
    expect(dist(a.pos, b.pos)).toBeCloseTo(4, 3)
  })

  it('una partícula anclada no se mueve', () => {
    const a = makeParticle({ x: 0, y: 0 }, 1)
    pin(a, { x: 0, y: 0 })
    const b = makeParticle({ x: 10, y: 0 }, 1)
    const c = { a, b, rest: 4, stiffness: 1 }
    for (let i = 0; i < 20; i++) solveDistance(c)
    expect(a.pos.x).toBeCloseTo(0)
    expect(dist(a.pos, b.pos)).toBeCloseTo(4, 3)
  })
})

describe('evaluateBalance', () => {
  const ppm = 100
  it('COM sobre la base de apoyo => score alto y dentro de base', () => {
    const com = { x: 5, y: 50 }
    const contacts = [
      { pos: { x: 0, y: 0 }, limb: 'LF' as const, type: 'foot' as const },
      { pos: { x: 10, y: 0 }, limb: 'RF' as const, type: 'foot' as const },
    ]
    const r = evaluateBalance(com, contacts, ppm)
    expect(r.withinBase).toBe(true)
    expect(r.score).toBeGreaterThan(50)
    // dos pies en línea horizontal: parada normal, no barn-door
    expect(r.barnDoor).toBe(false)
  })

  it('COM lejos de la base => score bajo', () => {
    const com = { x: 200, y: 50 } // 1.9 m fuera con ppm=100
    const contacts = [
      { pos: { x: 0, y: 0 }, limb: 'LF' as const, type: 'foot' as const },
      { pos: { x: 10, y: 0 }, limb: 'RF' as const, type: 'foot' as const },
    ]
    const r = evaluateBalance(com, contacts, ppm)
    expect(r.withinBase).toBe(false)
    expect(r.score).toBeLessThan(20)
  })

  it('detecta barn-door con dos apoyos apilados de un lado', () => {
    const com = { x: 0, y: 50 }
    const contacts = [
      { pos: { x: 30, y: 0 }, limb: 'RF' as const, type: 'foot' as const },
      { pos: { x: 40, y: 80 }, limb: 'RH' as const, type: 'jug' as const },
    ]
    const r = evaluateBalance(com, contacts, ppm)
    expect(r.barnDoor).toBe(true)
    expect(r.leverArmM).toBeGreaterThan(0.12)
  })

  it('una mano por encima del COM ensancha la base (contrabalance)', () => {
    // COM apenas a la derecha del único pie; sin mano queda fuera de apoyo.
    const com = { x: 30, y: 50 }
    const foot = { pos: { x: 0, y: 0 }, limb: 'RF' as const, type: 'foot' as const }
    const sinMano = evaluateBalance(com, [foot], ppm)
    expect(sinMano.withinBase).toBe(false)
    // una mano arriba a la derecha tracciona: el COM cae dentro de la base.
    const conMano = evaluateBalance(
      com,
      [foot, { pos: { x: 60, y: 90 }, limb: 'RH' as const, type: 'jug' as const }],
      ppm,
    )
    expect(conMano.assisted).toBe(true)
    expect(conMano.withinBase).toBe(true)
    expect(conMano.score).toBeGreaterThan(sinMano.score)
  })

  it('la fricción de la presa baja el score (sloper peor que jug)', () => {
    const com = { x: 5, y: 50 }
    const base = (t: 'jug' | 'sloper') => [
      { pos: { x: 0, y: 0 }, limb: 'LF' as const, type: t },
      { pos: { x: 10, y: 0 }, limb: 'RF' as const, type: t },
    ]
    const jug = evaluateBalance(com, base('jug'), ppm)
    const sloper = evaluateBalance(com, base('sloper'), ppm)
    expect(sloper.score).toBeLessThan(jug.score)
    expect(sloper.frictionFactor).toBeLessThan(jug.frictionFactor)
  })

  it('más contactos => más margen (4 supera a 2)', () => {
    const com = { x: 5, y: 50 }
    const two = [
      { pos: { x: 0, y: 0 }, limb: 'LF' as const, type: 'jug' as const },
      { pos: { x: 10, y: 0 }, limb: 'RF' as const, type: 'jug' as const },
    ]
    const four = [
      ...two,
      { pos: { x: 0, y: 90 }, limb: 'LH' as const, type: 'jug' as const },
      { pos: { x: 10, y: 90 }, limb: 'RH' as const, type: 'jug' as const },
    ]
    expect(evaluateBalance(com, four, ppm).score).toBeGreaterThan(
      evaluateBalance(com, two, ppm).score,
    )
    // 3+ apoyos: nunca barn-door
    expect(evaluateBalance(com, four, ppm).barnDoor).toBe(false)
  })

  it('cuelgue puro de manos: COM debajo es estable (péndulo)', () => {
    const hands = [
      { pos: { x: 0, y: 100 }, limb: 'LH' as const, type: 'jug' as const },
      { pos: { x: 10, y: 100 }, limb: 'RH' as const, type: 'jug' as const },
    ]
    const com = { x: 5, y: 0 } // colgando bien por debajo de las manos
    const r = evaluateBalance(com, hands, ppm)
    expect(r.assisted).toBe(true)
    expect(r.withinBase).toBe(true)
    expect(r.score).toBeGreaterThan(50)
  })
})
